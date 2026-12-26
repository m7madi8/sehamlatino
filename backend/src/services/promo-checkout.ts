import { createHash, randomBytes } from 'node:crypto'

import type { PoolClient } from 'pg'
import type { Payload } from 'payload'

import { snapshotAccessPolicy } from '@/lib/access-policy-snapshot'
import { resolveCourseAccessPolicyForGrant } from '@/lib/bachata-course-access'
import type { AccessDurationPolicy } from '@/lib/catalog-access-duration'
import type { DisplayCurrency } from '@/lib/catalog-currency'
import { getEnv } from '@/lib/env'
import { generateOrderReference } from '@/lib/order-reference'
import { withPgTransaction } from '@/lib/pg-pool'
import { normalizePromoCode } from '@/lib/promo-code'
import { resolvePromoCheckoutAmounts } from '@/lib/promo-discount'
import {
  assertCourseVisibleForPromoCheckout,
  assertPromoQuota,
  assertPromoUsableForPaidService,
  insertPromoRedemption,
  type PromoRowEligibility,
} from '@/services/promo-eligibility'
import { assertPromoCodesAcceptingCheckout } from '@/lib/promo-system-guard'
import { DEFAULT_PENDING_ORDER_TTL_SECONDS } from '@/lib/commerce-constants'
import { getConfiguredPaymentProvider } from '@/services/payment-provider'
import type { Student } from '@/payload-types'
import { recordSecurityAudit } from '@/services/audit-log'
import { isUniqueViolation, loadIdempotentCheckout, type CheckoutResult } from '@/services/checkout'
import { CommerceError } from '@/services/commerce-errors'
import { fulfillCommerceOrderAfterSettlement } from '@/services/commerce-order-fulfillment'
import { assertIntegerMinor } from '@/lib/money-minor'
import { resolveAuthoritativePrice } from '@/services/pricing-authority'
import {
  assertNoBlockingOwnership,
  findResumablePendingCourseOrder,
  loadCourseBySlug,
} from '@/services/purchase-eligibility'

export type PromoCheckoutResult = Omit<
  CheckoutResult,
  'orderStatus' | 'paymentStatus' | 'fulfillmentStatus' | 'paymentProvider' | 'checkoutAvailable'
> & {
  orderStatus: 'pending' | 'confirmed'
  paymentStatus: 'unpaid' | 'paid'
  fulfillmentStatus: 'unfulfilled' | 'fulfilled' | 'failed'
  discountMinor: number
  paymentSettled: boolean
  checkoutUrl: string
  paymentProvider: string
  checkoutAvailable: boolean
}

type PromoRow = PromoRowEligibility

function fingerprintPromoRequest(input: {
  courseSlug: string
  currency: string
  promoCode: string
  idempotencyKey: string
}): string {
  return createHash('sha256')
    .update(`${input.courseSlug}|${input.currency}|${input.promoCode}|${input.idempotencyKey}`)
    .digest('hex')
}

function libraryUrl(locale: 'ar' | 'en'): string {
  const origin = getEnv().FRONTEND_URL.replace(/\/$/, '')
  return locale === 'en' ? `${origin}/en/library.html` : `${origin}/library.html`
}

function asInt(value: string | number | null | undefined): number | null {
  if (value == null || value === '') return null
  return Number(value)
}

import { lockPromoByCode } from '@/services/promo-eligibility'

export {
  assertCourseVisibleForPromoCheckout,
  assertPromoUsableForPaidService as assertPromoUsable,
} from '@/services/promo-eligibility'

function presentPromo(order: {
  orderReference: string
  currency: DisplayCurrency
  totalMinor: number
  discountMinor: number
  expiresAt: string
  locale: 'ar' | 'en'
  paymentStatus?: string
  fulfillmentStatus?: string
  paymentProvider?: string
  paymentSettled?: boolean
  checkoutUrl?: string
}): PromoCheckoutResult {
  const paid = order.paymentStatus === 'paid'
  const settled = order.paymentSettled ?? paid
  const fulfillment =
    order.fulfillmentStatus === 'fulfilled' || order.fulfillmentStatus === 'failed'
      ? order.fulfillmentStatus
      : 'unfulfilled'
  return {
    orderReference: order.orderReference,
    orderStatus: paid ? 'confirmed' : 'pending',
    paymentStatus: paid ? 'paid' : 'unpaid',
    fulfillmentStatus: fulfillment,
    currency: order.currency,
    totalMinor: order.totalMinor,
    discountMinor: order.discountMinor,
    expiresAt: order.expiresAt,
    paymentProvider: order.paymentProvider ?? (settled ? 'promo' : getConfiguredPaymentProvider()),
    checkoutAvailable: settled ? true : getConfiguredPaymentProvider() !== 'unconfigured',
    paymentSettled: settled,
    checkoutUrl: order.checkoutUrl ?? (settled ? libraryUrl(order.locale) : ''),
  }
}

async function presentFromIdempotency(
  client: PoolClient,
  studentId: number,
  idemKey: string,
  fingerprint: string,
  locale: 'ar' | 'en',
): Promise<PromoCheckoutResult | null> {
  const existing = await loadIdempotentCheckout(client, studentId, idemKey, fingerprint)
  if (!existing) return null
  const money = await client.query<{
    discount_minor: string | number
    payment_status: string
    fulfillment_status: string
    expires_at: Date | string | null
  }>(
    `SELECT o.discount_minor, o.payment_status::text AS payment_status,
            o.fulfillment_status::text AS fulfillment_status, o.expires_at
     FROM checkout_idempotency ci
     JOIN orders o ON o.id = ci.order_id
     WHERE ci.student_id = $1 AND ci.idempotency_key = $2
     LIMIT 1`,
    [studentId, idemKey],
  )
  const doc = money.rows[0]
  const expiresAt =
    doc?.expires_at instanceof Date
      ? doc.expires_at.toISOString()
      : doc?.expires_at
        ? String(doc.expires_at)
        : existing.expiresAt
  return presentPromo({
    orderReference: existing.orderReference,
    currency: existing.currency,
    totalMinor: existing.totalMinor,
    discountMinor: assertIntegerMinor(Number(doc?.discount_minor ?? 0), 'discountMinor'),
    expiresAt,
    locale,
    paymentStatus: doc?.payment_status ?? existing.paymentStatus,
    fulfillmentStatus: doc?.fulfillment_status ?? existing.fulfillmentStatus,
  })
}

/**
 * Authenticated 100% promo checkout: pending order + redemption + verified $0 payment
 * in one transaction, then the existing fulfillment engine grants enrollment.
 */
export async function checkoutWithPromo(
  payload: Payload,
  student: Student,
  input: {
    courseSlug: string
    currency: DisplayCurrency
    promoCode: string
    idempotencyKey: string
    checkoutLocale?: 'ar' | 'en'
  },
): Promise<PromoCheckoutResult> {
  const idemKey = input.idempotencyKey.trim()
  if (!idemKey || idemKey.length > 128) {
    throw new CommerceError('Invalid idempotency key.', 'validation_error', 400)
  }

  const promoCode = normalizePromoCode(input.promoCode)
  if (!promoCode || promoCode.length > 64) {
    throw new CommerceError('Invalid promo code.', 'promo_invalid', 400)
  }
  assertPromoCodesAcceptingCheckout()

  const locale = input.checkoutLocale ?? 'ar'
  const fingerprint = fingerprintPromoRequest({
    courseSlug: input.courseSlug,
    currency: input.currency,
    promoCode,
    idempotencyKey: idemKey,
  })

  const replayUnderLock = (): Promise<PromoCheckoutResult | null> =>
    withPgTransaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', [
        `checkout-student:${student.id}`,
        idemKey,
      ])
      return presentFromIdempotency(client, student.id, idemKey, fingerprint, locale)
    })

  const early = await replayUnderLock()

  if (early) {
    if (early.paymentSettled && early.paymentStatus === 'paid' && early.fulfillmentStatus !== 'fulfilled') {
      await fulfillCommerceOrderAfterSettlement(payload, early.orderReference)
    }
    return early.paymentSettled
      ? { ...early, checkoutUrl: libraryUrl(locale), checkoutAvailable: true }
      : early
  }

  const course = await loadCourseBySlug(payload, input.courseSlug)
  assertCourseVisibleForPromoCheckout(course, promoCode, course.slug)
  await assertNoBlockingOwnership(payload, student.id, course.id)

  const resumable = await findResumablePendingCourseOrder(
    payload,
    student.id,
    course.id,
    input.currency,
  )
  if (resumable) {
    const adopted = await withPgTransaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', [
        `checkout-student:${student.id}`,
        idemKey,
      ])
      const replayed = await presentFromIdempotency(client, student.id, idemKey, fingerprint, locale)
      if (replayed) return replayed
      const existing = await loadIdempotentCheckout(client, student.id, idemKey, fingerprint)
      if (existing) {
        return presentFromIdempotency(client, student.id, idemKey, fingerprint, locale)
      }
      const money = await client.query<{
        discount_minor: string | number
        payment_status: string
        fulfillment_status: string
        expires_at: Date | string | null
      }>(
        `SELECT discount_minor, payment_status::text AS payment_status,
                fulfillment_status::text AS fulfillment_status, expires_at
         FROM orders WHERE id = $1`,
        [resumable.orderId],
      )
      const doc = money.rows[0]
      const row = await client.query<{ order_reference: string; currency: string; total_minor: string }>(
        `SELECT order_reference, currency::text, total_minor FROM orders WHERE id = $1`,
        [resumable.orderId],
      )
      const ord = row.rows[0]
      if (!ord || !doc) return null
      const expiresAt =
        doc.expires_at instanceof Date
          ? doc.expires_at.toISOString()
          : doc.expires_at
            ? String(doc.expires_at)
            : new Date().toISOString()
      return presentPromo({
        orderReference: ord.order_reference,
        currency: input.currency,
        totalMinor: assertIntegerMinor(Number(ord.total_minor), 'totalMinor'),
        discountMinor: assertIntegerMinor(Number(doc.discount_minor ?? 0), 'discountMinor'),
        expiresAt,
        locale,
        paymentStatus: doc.payment_status,
        fulfillmentStatus: doc.fulfillment_status,
      })
    })
    if (adopted) {
      if (
        adopted.paymentSettled &&
        adopted.paymentStatus === 'paid' &&
        adopted.fulfillmentStatus !== 'fulfilled'
      ) {
        await fulfillCommerceOrderAfterSettlement(payload, adopted.orderReference)
      }
      return adopted.paymentSettled
        ? { ...adopted, checkoutUrl: libraryUrl(locale), checkoutAvailable: true }
        : adopted
    }
  }

  const { amountMinor, snapshot } = resolveAuthoritativePrice(course, input.currency)
  const subtotalMinor = assertIntegerMinor(amountMinor, 'subtotalMinor')

  const policy = resolveCourseAccessPolicyForGrant(
    course.slug,
    (course.accessDuration ?? { kind: 'calendar_months', value: 12 }) as AccessDurationPolicy,
  )
  const accessSnapshot = snapshotAccessPolicy({
    courseId: course.id,
    courseSlug: course.slug,
    policy,
  })
  const title = typeof course.title === 'string' && course.title.trim() ? course.title : course.slug
  const now = new Date()
  const expiresAt = new Date(now.getTime() + DEFAULT_PENDING_ORDER_TTL_SECONDS * 1000)
  const orderReference = generateOrderReference(now)
  const itemId = randomBytes(12).toString('hex')
  const txnRef = `promo:${orderReference}`

  let created: PromoCheckoutResult
  try {
    created = await withPgTransaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', [
        `checkout-student:${student.id}`,
        idemKey,
      ])

      const replayed = await presentFromIdempotency(client, student.id, idemKey, fingerprint, locale)
      if (replayed) return replayed

      const promo = await lockPromoByCode(client, promoCode)
      if (!promo) {
        throw new CommerceError('Invalid promo code.', 'promo_invalid', 400)
      }
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', [
        'promo-redeem',
        String(promo.id),
      ])
      assertPromoUsableForPaidService(promo, course.slug)
      await assertPromoQuota(client, promo, student.id)

      const amounts = resolvePromoCheckoutAmounts(promo, input.currency, subtotalMinor)
      const { discountMinor, totalMinor, discountKind } = amounts

      const customerSnapshot = {
        studentId: student.id,
        email: student.email,
        firstName: student.firstName,
        lastName: student.lastName,
        checkoutLocale: locale,
        promoCode: promo.code,
        snapshottedAt: now.toISOString(),
      }
      const pricingSnapshot = {
        ...snapshot,
        promoCode: promo.code,
        discountKind,
        discountMinor,
        ...(amounts.discountPercent != null ? { discountPercent: amounts.discountPercent } : {}),
        ...(amounts.fixedFinalPriceMinor != null
          ? {
              fixedFinalPriceMinor: amounts.fixedFinalPriceMinor,
              fixedFinalCurrency: amounts.fixedFinalCurrency,
            }
          : {}),
      }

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
          $4, $5, 0, $6,
          $7::jsonb, $8::jsonb, $9::timestamptz, now(), now()
        )
        RETURNING id`,
        [
          orderReference,
          student.id,
          input.currency,
          subtotalMinor,
          discountMinor,
          totalMinor,
          JSON.stringify(pricingSnapshot),
          JSON.stringify(customerSnapshot),
          expiresAt.toISOString(),
        ],
      )
      const orderId = inserted.rows[0]!.id

      await client.query(
        `INSERT INTO orders_items (
          id, _order, _parent_id, course_id, product_type, title_snapshot, slug_snapshot,
          quantity, unit_price_minor, currency, line_total_minor,
          access_policy_snapshot_kind, access_policy_snapshot_value,
          access_policy_snapshot_course_id, access_policy_snapshot_course_slug,
          access_policy_snapshot_snapshotted_at
        ) VALUES (
          $1, 1, $2, $3, 'online_course'::enum_orders_items_product_type,
          $4, $5, 1, $6, $7::enum_orders_items_currency, $6,
          $8::enum_orders_items_access_policy_snapshot_kind, $9, $10, $11, $12::timestamptz
        )`,
        [
          itemId,
          orderId,
          course.id,
          title,
          course.slug,
          subtotalMinor,
          input.currency,
          accessSnapshot.kind,
          accessSnapshot.value ?? null,
          accessSnapshot.courseId,
          accessSnapshot.courseSlug,
          accessSnapshot.snapshottedAt,
        ],
      )

      await client.query(
        `INSERT INTO checkout_idempotency (
          student_id, idempotency_key, request_fingerprint, order_id, updated_at, created_at
        ) VALUES ($1, $2, $3, $4, now(), now())`,
        [student.id, idemKey, fingerprint, orderId],
      )

      await insertPromoRedemption(client, promo, student.id, orderId)

      if (totalMinor > 0) {
        const provider = getConfiguredPaymentProvider()
        return presentPromo({
          orderReference,
          currency: input.currency,
          totalMinor,
          discountMinor,
          expiresAt: expiresAt.toISOString(),
          locale,
          paymentStatus: 'unpaid',
          fulfillmentStatus: 'unfulfilled',
          paymentProvider: provider,
          paymentSettled: false,
          checkoutUrl: '',
        })
      }

      const payment = await client.query<{ id: number }>(
        `INSERT INTO payments (
          order_id, provider, provider_transaction_reference, provider_session_reference,
          currency, amount_minor, status, verification_status,
          updated_at, created_at
        ) VALUES (
          $1, 'promo', $2, $3,
          $4::enum_payments_currency, 0,
          'initiated'::enum_payments_status,
          'unverified'::enum_payments_verification_status,
          now(), now()
        )
        RETURNING id`,
        [orderId, txnRef, orderReference, input.currency],
      )
      const paymentId = payment.rows[0]!.id

      const orderPaid = await client.query(
        `UPDATE orders
         SET payment_status = 'paid'::enum_orders_payment_status,
             order_status = 'confirmed'::enum_orders_order_status,
             paid_at = $2,
             updated_at = now()
         WHERE id = $1
           AND payment_status = 'unpaid'::enum_orders_payment_status`,
        [orderId, now.toISOString()],
      )
      if (orderPaid.rowCount !== 1) {
        throw new CommerceError('Promo order could not be settled.', 'promo_settle_failed', 500)
      }

      const paymentPaid = await client.query(
        `UPDATE payments
         SET status = 'succeeded'::enum_payments_status,
             verification_status = 'verified'::enum_payments_verification_status,
             verified_at = $2,
             amount_minor = 0,
             updated_at = now()
         WHERE id = $1
           AND verification_status = 'unverified'::enum_payments_verification_status`,
        [paymentId, now.toISOString()],
      )
      if (paymentPaid.rowCount !== 1) {
        throw new CommerceError('Promo payment could not be verified.', 'promo_settle_failed', 500)
      }

      return presentPromo({
        orderReference,
        currency: input.currency,
        totalMinor,
        discountMinor,
        expiresAt: expiresAt.toISOString(),
        locale,
        paymentStatus: 'paid',
        fulfillmentStatus: 'unfulfilled',
        paymentProvider: 'promo',
        paymentSettled: true,
      })
    })
  } catch (err) {
    if (isUniqueViolation(err, 'promo_redemptions_promo_student')) {
      throw new CommerceError('You have already used this promo code.', 'promo_already_used', 409)
    }
    if (isUniqueViolation(err, 'checkout_idempotency_student_idempotency_key')) {
      const raced = await replayUnderLock()
      if (raced) return raced
    }
    throw err
  }

  await recordSecurityAudit(payload, 'order_created', {
    actorType: 'student',
    actorId: student.id,
    subjectType: 'order',
    subjectId: created.orderReference,
    metadata: {
      currency: input.currency,
      totalMinor: created.totalMinor,
      courseSlug: course.slug,
      promo: 1,
    },
  })

  if (!created.paymentSettled) {
    return created
  }

  await recordSecurityAudit(payload, 'payment_verified', {
    actorType: 'system',
    subjectType: 'payment',
    subjectId: created.orderReference,
    metadata: { provider: 'promo', amountMinor: 0 },
  })

  const fulfillment = await fulfillCommerceOrderAfterSettlement(payload, created.orderReference)
  if (fulfillment.outcome === 'failed') {
    throw new CommerceError('Promo order could not be fulfilled.', 'promo_settle_failed', 500)
  }

  const granted =
    fulfillment.outcome === 'fulfilled' ||
    fulfillment.outcome === 'already_fulfilled' ||
    (fulfillment.outcome === 'skipped' && fulfillment.reason === 'already_enrolled_other_source')

  return {
    ...created,
    orderStatus: 'confirmed',
    paymentStatus: 'paid',
    fulfillmentStatus: granted ? 'fulfilled' : created.fulfillmentStatus,
    paymentSettled: true,
  }
}
