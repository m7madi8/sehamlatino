import { createHash, randomBytes } from 'node:crypto'

import type { Payload } from 'payload'

import type { DisplayCurrency } from '@/lib/catalog-currency'
import { DEFAULT_PENDING_ORDER_TTL_SECONDS } from '@/lib/commerce-constants'
import { GIFT_PRODUCTS_COLLECTION } from '@/lib/constants'
import { isValidEmail, normalizeEmail } from '@/lib/normalize-email'
import { assertIntegerMinor } from '@/lib/money-minor'
import { generateOrderReference } from '@/lib/order-reference'
import { withPgTransaction } from '@/lib/pg-pool'
import { parseWhatsAppPhone } from '@/lib/whatsapp-phone'
import type { GiftProduct, Student } from '@/payload-types'
import { recordSecurityAudit } from '@/services/audit-log'
import {
  isUniqueViolation,
  loadIdempotentCheckout,
  presentCheckout,
  type CheckoutResult,
} from '@/services/checkout'
import { CommerceError } from '@/services/commerce-errors'
import { assertPaymentProviderAvailable } from '@/services/payment-provider'

export const GIFT_RECIPIENT_NAME_MAX = 80
export const GIFT_SENDER_NAME_MAX = 80
export const GIFT_MESSAGE_MAX = 500

export type GiftDeliveryChannel = 'email' | 'whatsapp'

export type GiftCheckoutBody = {
  giftSlug: string
  currency: DisplayCurrency
  deliveryChannel: GiftDeliveryChannel
  senderName: string
  senderEmail: string
  senderWhatsAppCountryCode: string
  senderWhatsAppNationalNumber: string
  recipientName: string
  recipientWhatsAppCountryCode?: string
  recipientWhatsAppNationalNumber?: string
  recipientEmail?: string
  giftMessage?: string
  checkoutLocale?: 'ar' | 'en'
  idempotencyKey: string
}

/** Gift metadata persisted in `orders.customer_snapshot.gift` — read again at fulfillment time. */
export type GiftOrderSnapshot = {
  giftSlug: string
  giftProductId: number
  fulfillmentMode: string
  deliveryChannel: GiftDeliveryChannel
  recipientName: string
  recipientWhatsappE164: string | null
  recipientEmail: string | null
  senderName: string
  senderEmail: string
  senderPhoneE164: string
  message: string | null
}

type GiftPricingSnapshot = {
  kind: 'gift_product'
  giftProductId: number
  giftSlug: string
  currency: DisplayCurrency
  amountMinor: number
  commercialReady: boolean
  purchasable: boolean
  snapshottedAt: string
}

type ValidatedGiftInput = {
  deliveryChannel: GiftDeliveryChannel
  recipientName: string
  recipientWhatsappE164: string | null
  recipientEmail: string | null
  senderName: string
  senderEmail: string
  senderPhoneE164: string
  message: string | null
}

function stripControlChars(value: string): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
}

function cleanSingleLine(value: unknown, max: number): string {
  if (typeof value !== 'string') return ''
  return stripControlChars(value).replace(/\s+/g, ' ').trim().slice(0, max)
}

function validationError(message: string): CommerceError {
  return new CommerceError(message, 'validation_error', 400)
}

/** Pure validation of buyer-supplied gift fields (no I/O). */
function requireEmail(value: unknown, label: string): string {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!raw || raw.length > 254 || !isValidEmail(raw)) {
    throw validationError(`${label} is required.`)
  }
  return normalizeEmail(raw)
}

function requirePhone(countryCode: unknown, nationalNumber: unknown, label: string): string {
  const phone = parseWhatsAppPhone(String(countryCode ?? ''), String(nationalNumber ?? ''))
  if (!phone.ok || !phone.e164) throw validationError(`A valid ${label} phone number is required.`)
  return phone.e164
}

/**
 * Buyer-supplied gift fields. Account profile is never a substitute for the explicit sender fields.
 * The `student` argument is kept so existing callers compile; it is not read.
 */
export function validateGiftCheckoutInput(
  body: Pick<
    GiftCheckoutBody,
    | 'deliveryChannel'
    | 'senderName'
    | 'senderEmail'
    | 'senderWhatsAppCountryCode'
    | 'senderWhatsAppNationalNumber'
    | 'recipientName'
    | 'recipientWhatsAppCountryCode'
    | 'recipientWhatsAppNationalNumber'
    | 'recipientEmail'
    | 'giftMessage'
  >,
  _student?: Pick<Student, 'firstName' | 'lastName' | 'email'>,
): ValidatedGiftInput {
  void _student
  const channel = body.deliveryChannel
  if (channel !== 'email' && channel !== 'whatsapp') {
    throw validationError('Choose email or WhatsApp for delivery.')
  }

  const senderName = cleanSingleLine(body.senderName, GIFT_SENDER_NAME_MAX)
  if (!senderName) throw validationError('Sender name is required.')
  const senderEmail = requireEmail(body.senderEmail, 'Sender email')
  const senderPhoneE164 = requirePhone(
    body.senderWhatsAppCountryCode,
    body.senderWhatsAppNationalNumber,
    'sender',
  )

  const recipientName = cleanSingleLine(body.recipientName, GIFT_RECIPIENT_NAME_MAX)
  if (!recipientName) throw validationError('Recipient name is required.')

  let recipientEmail: string | null = null
  let recipientWhatsappE164: string | null = null
  if (channel === 'email') {
    recipientEmail = requireEmail(body.recipientEmail, 'Recipient email')
  } else {
    recipientWhatsappE164 = requirePhone(
      body.recipientWhatsAppCountryCode,
      body.recipientWhatsAppNationalNumber,
      'recipient',
    )
  }

  let message: string | null = null
  if (typeof body.giftMessage === 'string' && body.giftMessage.trim()) {
    const cleaned = stripControlChars(body.giftMessage).replace(/\r\n/g, '\n').trim()
    if (cleaned.length > GIFT_MESSAGE_MAX) {
      throw validationError(`Gift message must be at most ${GIFT_MESSAGE_MAX} characters.`)
    }
    message = cleaned
  }

  return {
    deliveryChannel: channel,
    recipientName,
    recipientWhatsappE164,
    recipientEmail,
    senderName,
    senderEmail,
    senderPhoneE164,
    message,
  }
}

async function loadGiftProductBySlug(
  payload: Payload,
  giftSlug: string,
  locale: 'ar' | 'en',
): Promise<GiftProduct | null> {
  const products = await payload.find({
    collection: GIFT_PRODUCTS_COLLECTION,
    where: { slug: { equals: giftSlug.trim().toLowerCase() } },
    locale,
    fallbackLocale: locale === 'ar' ? 'en' : 'ar',
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  return (products.docs[0] as GiftProduct | undefined) ?? null
}

function relatedCourseId(product: GiftProduct): number | null {
  const rc = product.relatedCourse
  if (rc == null) return null
  return typeof rc === 'object' ? rc.id : rc
}

/**
 * Catalog gate for gift purchase: published + commercially ready + purchasable price + provider.
 * Returns the product so callers do not need a second lookup.
 */
export async function assertGiftCheckoutEligibility(
  payload: Payload,
  giftSlug: string,
  currency: DisplayCurrency,
  locale: 'ar' | 'en' = 'ar',
): Promise<{ product: GiftProduct; amountMinor: number }> {
  const product = await loadGiftProductBySlug(payload, giftSlug, locale)
  if (!product || product.status !== 'published') {
    throw new CommerceError('Gift product not found.', 'not_found', 404)
  }
  if (product.availability?.commercialReady !== true) {
    throw new CommerceError('This gift is not available for purchase yet.', 'commerce_not_ready', 403)
  }
  const price = (product.pricing || []).find((p) => p.currency === currency)
  if (!price?.purchasable) {
    throw new CommerceError('This gift cannot be purchased in the selected currency.', 'commerce_not_ready', 403)
  }
  if (product.fulfillmentMode === 'digital_course' && relatedCourseId(product) == null) {
    throw new CommerceError('This gift is not available for purchase yet.', 'commerce_not_ready', 403)
  }

  let amountMinor: number
  try {
    amountMinor = assertIntegerMinor(price.amountMinor, 'amountMinor')
  } catch {
    throw new CommerceError('Catalog price is invalid.', 'pricing_invalid', 500)
  }
  if (amountMinor <= 0) {
    throw new CommerceError('Catalog price is invalid.', 'pricing_invalid', 500)
  }

  try {
    assertPaymentProviderAvailable()
  } catch {
    throw new CommerceError(
      'Gift checkout is not enabled until payment verification is configured.',
      'payment_provider_unavailable',
      503,
    )
  }

  return { product, amountMinor }
}

function fingerprintGiftRequest(input: GiftCheckoutBody, validated: ValidatedGiftInput): string {
  return createHash('sha256')
    .update(
      [
        'gift',
        input.giftSlug.trim().toLowerCase(),
        input.currency,
        validated.deliveryChannel,
        validated.recipientWhatsappE164 ?? '',
        validated.recipientName,
        validated.recipientEmail ?? '',
        validated.message ?? '',
        validated.senderName,
        validated.senderEmail,
        validated.senderPhoneE164,
        input.idempotencyKey.trim(),
      ].join('|'),
    )
    .digest('hex')
}

/**
 * Creates a PENDING gift order (no voucher yet). The voucher is issued only after verified payment
 * settlement — see `commerce-order-fulfillment.ts` → `issueGiftVoucherAfterPayment`.
 */
export async function createGiftCheckout(
  payload: Payload,
  student: Student,
  body: GiftCheckoutBody,
): Promise<CheckoutResult> {
  const idemKey = body.idempotencyKey.trim()
  if (!idemKey || idemKey.length > 128) {
    throw new CommerceError('Invalid idempotency key.', 'validation_error', 400)
  }

  const validated = validateGiftCheckoutInput(body, student)
  const fingerprint = fingerprintGiftRequest(body, validated)
  const locale = body.checkoutLocale === 'en' ? 'en' : 'ar'

  const replayUnderLock = async (): Promise<CheckoutResult | null> =>
    withPgTransaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', [
        `checkout-student:${student.id}`,
        idemKey,
      ])
      return loadIdempotentCheckout(client, student.id, idemKey, fingerprint)
    })

  // Idempotent replay wins over catalog re-checks (a retry must still reach the same hosted checkout).
  const earlyReplay = await replayUnderLock()
  if (earlyReplay) return earlyReplay

  const { product, amountMinor } = await assertGiftCheckoutEligibility(
    payload,
    body.giftSlug,
    body.currency,
    locale,
  )
  const totalMinor = amountMinor

  const now = new Date()
  const expiresAt = new Date(now.getTime() + DEFAULT_PENDING_ORDER_TTL_SECONDS * 1000)
  const orderReference = generateOrderReference(now)
  const itemId = randomBytes(12).toString('hex')
  const title = typeof product.title === 'string' && product.title.trim() ? product.title : product.slug

  const pricingSnapshot: GiftPricingSnapshot = {
    kind: 'gift_product',
    giftProductId: product.id,
    giftSlug: product.slug,
    currency: body.currency,
    amountMinor: totalMinor,
    commercialReady: product.availability?.commercialReady === true,
    purchasable: true,
    snapshottedAt: now.toISOString(),
  }

  const giftSnapshot: GiftOrderSnapshot = {
    giftSlug: product.slug,
    giftProductId: product.id,
    fulfillmentMode: product.fulfillmentMode,
    deliveryChannel: validated.deliveryChannel,
    recipientName: validated.recipientName,
    recipientWhatsappE164: validated.recipientWhatsappE164 ?? '',
    recipientEmail: validated.recipientEmail,
    senderName: validated.senderName,
    senderEmail: validated.senderEmail,
    senderPhoneE164: validated.senderPhoneE164,
    message: validated.message,
  }

  const customerSnapshot = {
    studentId: student.id,
    email: student.email,
    firstName: student.firstName,
    lastName: student.lastName,
    checkoutLocale: locale,
    snapshottedAt: now.toISOString(),
    gift: giftSnapshot,
  }

  let result: CheckoutResult
  try {
    result = await withPgTransaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', [
        `checkout-student:${student.id}`,
        idemKey,
      ])

      const replay = await loadIdempotentCheckout(client, student.id, idemKey, fingerprint)
      if (replay) return replay

      const inserted = await client.query<{ id: number }>(
        `INSERT INTO orders (
          order_reference, student_id, order_status, payment_status, fulfillment_status,
          currency, subtotal_minor, discount_minor, tax_minor, total_minor,
          pricing_snapshot, customer_snapshot, expires_at, updated_at, created_at
        ) VALUES (
          $1, $2,
          'pending'::enum_orders_order_status,
          'unpaid'::enum_orders_payment_status,
          'unfulfilled'::enum_orders_fulfillment_status,
          $3::enum_orders_currency,
          $4, 0, 0, $4,
          $5::jsonb, $6::jsonb, $7::timestamptz, now(), now()
        )
        RETURNING id`,
        [
          orderReference,
          student.id,
          body.currency,
          totalMinor,
          JSON.stringify(pricingSnapshot),
          JSON.stringify(customerSnapshot),
          expiresAt.toISOString(),
        ],
      )
      const orderId = inserted.rows[0]!.id

      await client.query(
        `INSERT INTO orders_items (
          id, _order, _parent_id, course_id, gift_product_id, product_type, title_snapshot, slug_snapshot,
          quantity, unit_price_minor, currency, line_total_minor
        ) VALUES (
          $1, 1, $2, NULL, $3, 'gift_product'::enum_orders_items_product_type,
          $4, $5, 1, $6, $7::enum_orders_items_currency, $6
        )`,
        [itemId, orderId, product.id, title, product.slug, totalMinor, body.currency],
      )

      await client.query(
        `INSERT INTO checkout_idempotency (
          student_id, idempotency_key, request_fingerprint, order_id, updated_at, created_at
        ) VALUES ($1, $2, $3, $4, now(), now())`,
        [student.id, idemKey, fingerprint, orderId],
      )

      return presentCheckout({
        id: orderId,
        order_reference: orderReference,
        order_status: 'pending',
        payment_status: 'unpaid',
        fulfillment_status: 'unfulfilled',
        currency: body.currency,
        total_minor: totalMinor,
        expires_at: expiresAt,
      })
    })
  } catch (err) {
    if (isUniqueViolation(err, 'checkout_idempotency_student_idempotency_key')) {
      const replayed = await replayUnderLock()
      if (replayed) return replayed
    }
    throw err
  }

  await recordSecurityAudit(payload, 'order_created', {
    actorType: 'student',
    actorId: student.id,
    subjectType: 'order',
    subjectId: result.orderReference,
    metadata: {
      currency: body.currency,
      totalMinor,
      giftSlug: product.slug,
      productType: 'gift_product',
    },
  })

  return result
}
