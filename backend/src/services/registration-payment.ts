import { randomBytes } from 'node:crypto'

import type { Payload } from 'payload'

import { snapshotAccessPolicy } from '@/lib/access-policy-snapshot'
import { resolveCourseAccessPolicyForGrant } from '@/lib/bachata-course-access'
import type { DisplayCurrency } from '@/lib/catalog-currency'
import { isDisplayCurrency } from '@/lib/catalog-currency'
import { DEFAULT_PENDING_ORDER_TTL_SECONDS } from '@/lib/commerce-constants'
import {
  REGISTRATION_REQUESTS_COLLECTION,
  ORDERS_COLLECTION,
} from '@/lib/constants'
import { generateOrderReference } from '@/lib/order-reference'
import { assertIntegerMinor } from '@/lib/money-minor'
import { withPgTransaction } from '@/lib/pg-pool'
import {
  registrationKindToProductType,
  type RegistrationServiceKind,
  type ServicePricingMode,
} from '@/lib/registration-constants'
import type { RegistrationRequest, Student } from '@/payload-types'
import {
  checkAudienceEligibility,
  type ApplicantGender,
} from '@/lib/audience-eligibility'
import { assertPrivateLessonApprovedPriceMinor } from '@/lib/private-lesson-price'
import { isCouplesInPersonPackageSelection } from '@/lib/registration-package-catalog'
import { attachHostedCheckoutToOrder } from '@/services/checkout-hosted-payment'
import type { HypFetchFn } from '@/services/hyp'
import { presentCheckout, type CheckoutResult } from '@/services/checkout'
import { loadOrderByReference, assertOrderChargeable, orderDisplayCurrency } from '@/services/commerce-order'
import { CommerceError } from '@/services/commerce-errors'
import { assertPaymentProviderAvailable } from '@/services/payment-provider'
import { resolveRegistrationService } from '@/services/registration-catalog'
import {
  assertOrderMatchesAuthoritativeCharge,
  resolveAuthoritativeRegistrationCharge,
} from '@/lib/registration-order-pricing'
import {
  mapPromoCommerceError,
  recordRegistrationPromoRedemption,
  resolveRegistrationPromoPricing,
  readRegistrationPromoCode,
} from '@/services/promo-registration'
import type { CatalogLocale } from '@/lib/catalog-dto'
import { validatePaymentCheckoutUrl, PaymentUrlValidationError } from '@/lib/validate-payment-url'

const COMMERCE_CTX = { commerceSystem: true as const }

type ServiceSnapshot = {
  slug?: string
  title?: string
  kind?: RegistrationServiceKind
  pricingMode?: ServicePricingMode
  courseId?: number
  selectedPackageSlug?: string
  packageSelectionKey?: string
}

export class RegistrationPaymentError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status = 400,
  ) {
    super(message)
  }
}

function linkedStudentId(doc: RegistrationRequest): number | null {
  if (typeof doc.linkedStudent === 'object' && doc.linkedStudent) return doc.linkedStudent.id
  if (typeof doc.linkedStudent === 'number') return doc.linkedStudent
  return null
}

async function loadLinkedStudent(
  payload: Payload,
  doc: RegistrationRequest,
): Promise<Student | null> {
  const id = linkedStudentId(doc)
  if (id == null) return null
  try {
    return await payload.findByID({ collection: 'students', id, overrideAccess: true })
  } catch {
    return null
  }
}

async function findReusableRegistrationOrder(
  payload: Payload,
  requestId: number,
): Promise<CheckoutResult | null> {
  const rows = await payload.find({
    collection: ORDERS_COLLECTION,
    where: {
      and: [
        { registrationRequest: { equals: requestId } },
        { paymentStatus: { equals: 'unpaid' } },
        { orderStatus: { equals: 'pending' } },
      ],
    },
    sort: '-createdAt',
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const order = rows.docs[0]
  if (!order?.orderReference) return null
  try {
    assertOrderChargeable(order)
  } catch {
    return null
  }
  return {
    orderReference: order.orderReference,
    orderStatus: 'pending',
    paymentStatus: 'unpaid',
    fulfillmentStatus: 'unfulfilled',
    currency: orderDisplayCurrency(order),
    totalMinor: order.totalMinor,
    expiresAt: order.expiresAt ?? new Date().toISOString(),
    paymentProvider: 'hyp',
    checkoutAvailable: true,
  }
}

function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  return { firstName: parts[0] || fullName, lastName: parts.slice(1).join(' ') }
}

export function resolveApprovedPriceMinor(input: {
  pricingMode: ServicePricingMode
  defaultPriceMinor: number | null
  staffPriceMinor?: number
}): number {
  if (input.pricingMode === 'fixed') {
    const minor =
      input.defaultPriceMinor != null && input.defaultPriceMinor > 0
        ? input.defaultPriceMinor
        : input.staffPriceMinor
    if (minor == null) {
      throw new RegistrationPaymentError('Fixed price is not configured for this service.', 'price_not_configured')
    }
    return assertPrivateLessonApprovedPriceMinor(minor)
  }
  if (input.staffPriceMinor == null) {
    throw new RegistrationPaymentError('Staff must set a price before payment.', 'price_required')
  }
  return assertPrivateLessonApprovedPriceMinor(input.staffPriceMinor)
}

export async function resolveRegistrationWhatsAppCharge(
  payload: Payload,
  doc: RegistrationRequest,
): Promise<{ amountMinor: number; currency: string }> {
  const approval = doc.approvalSnapshot
  const fallbackCurrency = String(approval?.currency ?? 'ILS')
  const linkedOrderId =
    typeof doc.linkedOrder === 'object' && doc.linkedOrder
      ? doc.linkedOrder.id
      : typeof doc.linkedOrder === 'number'
        ? doc.linkedOrder
        : null
  if (linkedOrderId) {
    const order = await payload.findByID({
      collection: ORDERS_COLLECTION,
      id: linkedOrderId,
      overrideAccess: true,
    })
    if (order && typeof order.totalMinor === 'number') {
      return { amountMinor: order.totalMinor, currency: String(order.currency ?? fallbackCurrency) }
    }
  }
  if (typeof approval?.finalPriceMinor === 'number') {
    return { amountMinor: approval.finalPriceMinor, currency: fallbackCurrency }
  }
  throw new RegistrationPaymentError('Approval snapshot missing price.', 'price_missing', 400)
}

async function createRegistrationOrder(
  payload: Payload,
  doc: RegistrationRequest,
  subtotalMinor: number,
  currency: DisplayCurrency,
  courseId: number | null,
  courseSlug: string | null,
  title: string,
  productType: ReturnType<typeof registrationKindToProductType>,
): Promise<CheckoutResult> {
  const now = new Date()
  const expiresAt = new Date(now.getTime() + DEFAULT_PENDING_ORDER_TTL_SECONDS * 1000)
  const orderReference = generateOrderReference(now)
  const itemId = randomBytes(12).toString('hex').slice(0, 24)
  const snap = doc.serviceSnapshot as ServiceSnapshot | null
  const slug = snap?.slug ?? courseSlug ?? 'service'
  const { firstName, lastName } = splitName(doc.fullName)
  const studentId =
    typeof doc.linkedStudent === 'object' && doc.linkedStudent
      ? doc.linkedStudent.id
      : typeof doc.linkedStudent === 'number'
        ? doc.linkedStudent
        : null

  const customerSnapshot: Record<string, unknown> = {
    studentId,
    email: doc.email,
    firstName,
    lastName,
    phoneE164: doc.whatsappE164,
    location: doc.location,
    checkoutLocale: doc.preferredLocale ?? 'ar',
    registrationRequestReference: doc.requestReference,
    snapshottedAt: now.toISOString(),
  }

  const promoCode = readRegistrationPromoCode(doc)

  return withPgTransaction(async (client) => {
    const pricing = await resolveRegistrationPromoPricing(
      client,
      doc,
      slug,
      currency,
      subtotalMinor,
    ).catch((err: unknown) => {
      mapPromoCommerceError(err)
    })

    const { subtotalMinor: subtotal, discountMinor, totalMinor } = pricing
    const pricingSnapshot = {
      registrationRequestId: doc.id,
      requestReference: doc.requestReference,
      serviceKind: doc.serviceKind,
      amountMinor: subtotal,
      currency,
      snapshottedAt: now.toISOString(),
      ...(promoCode ? { promoCode, discountMinor, discountKind: pricing.amountsMeta?.discountKind } : {}),
      ...(pricing.amountsMeta?.discountPercent != null
        ? { discountPercent: pricing.amountsMeta.discountPercent }
        : {}),
    }

    if (promoCode) {
      customerSnapshot.promoCode = promoCode
    }

    const inserted = await client.query<{ id: number }>(
      `INSERT INTO orders (
          order_reference, student_id, registration_request_id,
          order_status, payment_status, fulfillment_status,
          currency, subtotal_minor, discount_minor, tax_minor, total_minor,
          pricing_snapshot, customer_snapshot, expires_at, updated_at, created_at
        ) VALUES (
          $1, $2, $3,
          'pending'::enum_orders_order_status,
          'unpaid'::enum_orders_payment_status,
          'unfulfilled'::enum_orders_fulfillment_status,
          $4::enum_orders_currency,
          $5, $6, 0, $7,
          $8::jsonb, $9::jsonb, $10::timestamptz, now(), now()
        )
        RETURNING id`,
      [
        orderReference,
        studentId,
        doc.id,
        currency,
        subtotal,
        discountMinor,
        totalMinor,
        JSON.stringify(pricingSnapshot),
        JSON.stringify(customerSnapshot),
        expiresAt.toISOString(),
      ],
    )
    const orderId = inserted.rows[0]!.id

    if (pricing.promo) {
      await recordRegistrationPromoRedemption(client, doc, pricing.promo, orderId)
    }

    const access =
      productType === 'online_course' && courseId && courseSlug
        ? snapshotAccessPolicy({
            courseId,
            courseSlug,
            policy: resolveCourseAccessPolicyForGrant(courseSlug, { kind: 'calendar_months', value: 12 }),
            snapshottedAt: now,
          })
        : null

    await client.query(
      `INSERT INTO orders_items (
          id, _order, _parent_id, course_id, gift_product_id, product_type, title_snapshot, slug_snapshot,
          quantity, unit_price_minor, currency, line_total_minor,
          access_policy_snapshot_kind, access_policy_snapshot_value,
          access_policy_snapshot_course_id, access_policy_snapshot_course_slug,
          access_policy_snapshot_snapshotted_at
        ) VALUES (
          $1, 1, $2, $3, NULL, $4::enum_orders_items_product_type,
          $5, $6, 1, $7, $8::enum_orders_items_currency, $7,
          $9::enum_orders_items_access_policy_snapshot_kind, $10, $11, $12, $13::timestamptz
        )`,
      [
        itemId,
        orderId,
        courseId,
        productType,
        title,
        slug,
        subtotal,
        currency,
        access?.kind ?? null,
        access?.value ?? null,
        access?.courseId ?? null,
        access?.courseSlug ?? null,
        access?.snapshottedAt ?? null,
      ],
    )

    return presentCheckout({
      id: orderId,
      order_reference: orderReference,
      order_status: 'pending',
      payment_status: 'unpaid',
      fulfillment_status: 'unfulfilled',
      currency,
      total_minor: totalMinor,
      expires_at: expiresAt,
    })
  })
}

export async function issueRegistrationPayment(
  payload: Payload,
  requestId: number,
  input: {
    /** Authoritative charge in agorot (server-internal after approval). */
    finalPriceMinor?: number
    currency?: DisplayCurrency
    agreementDetails?: string
    locale: CatalogLocale
    /** Integration tests only — mock Hyp APISign without real network. */
    hypFetch?: HypFetchFn
  },
): Promise<{
  checkoutUrl: string
  orderReference: string
  totalMinor: number
  discountMinor: number
  subtotalMinor: number
  paymentId: number
}> {
  const doc = await payload.findByID({
    collection: REGISTRATION_REQUESTS_COLLECTION,
    id: requestId,
    depth: 0,
    overrideAccess: true,
  })
  if (!doc) throw new RegistrationPaymentError('Request not found.', 'not_found', 404)

  const snap = doc.serviceSnapshot as ServiceSnapshot | null
  const kind = doc.serviceKind as RegistrationServiceKind
  const slug = snap?.slug ?? ''
  const service = await resolveRegistrationService(payload, kind, slug, input.locale)

  const gender = doc.gender as ApplicantGender
  const couplesPackage = isCouplesInPersonPackageSelection({
    packageSelectionKey: snap?.packageSelectionKey,
    catalogSlug: snap?.selectedPackageSlug,
  })
  if (gender !== 'prefer_not_say' && !couplesPackage) {
    const eligible = checkAudienceEligibility(service.audienceEligibility, gender)
    if (!eligible.ok) {
      throw new RegistrationPaymentError('Applicant is not eligible for this service.', 'eligibility_blocked', 403)
    }
  }

  const charge = await resolveAuthoritativeRegistrationCharge(
    payload,
    doc,
    input.locale,
    input.finalPriceMinor,
  )
  const subtotalMinor = charge.subtotalMinor
  const currency = charge.currency

  assertIntegerMinor(subtotalMinor, 'amountMinor')
  assertPaymentProviderAvailable()

  let checkout: CheckoutResult | null = await findReusableRegistrationOrder(payload, requestId)

  const linkedOrderId =
    typeof doc.linkedOrder === 'object' && doc.linkedOrder
      ? doc.linkedOrder.id
      : typeof doc.linkedOrder === 'number'
        ? doc.linkedOrder
        : null

  if (!checkout && linkedOrderId) {
    const orderRow = await payload.findByID({
      collection: ORDERS_COLLECTION,
      id: linkedOrderId,
      overrideAccess: true,
    })
    if (orderRow?.orderReference) {
      const existing = await loadOrderByReference(payload, orderRow.orderReference)
      if (existing) {
        assertOrderChargeable(existing)
        if (existing.currency !== currency) {
          throw new RegistrationPaymentError(
            'Existing order price mismatch — contact support.',
            'order_snapshot_mismatch',
            409,
          )
        }
        assertOrderMatchesAuthoritativeCharge(existing, charge)
        const expectedPromo = readRegistrationPromoCode(doc)
        const snap = existing.pricingSnapshot as { promoCode?: string } | null
        if (expectedPromo && snap?.promoCode !== expectedPromo) {
          throw new RegistrationPaymentError(
            'Existing order price mismatch — contact support.',
            'order_snapshot_mismatch',
            409,
          )
        }
        checkout = {
          orderReference: existing.orderReference,
          orderStatus: 'pending',
          paymentStatus: 'unpaid',
          fulfillmentStatus: 'unfulfilled',
          currency: existing.currency as DisplayCurrency,
          totalMinor: existing.totalMinor,
          expiresAt: existing.expiresAt ?? new Date().toISOString(),
          paymentProvider: 'hyp',
          checkoutAvailable: true,
        }
      } else {
        checkout = await createRegistrationOrder(
          payload,
          doc,
          subtotalMinor,
          currency,
          service.courseId ?? null,
          service.slug,
          service.title,
          registrationKindToProductType(kind),
        )
      }
    } else {
      checkout = await createRegistrationOrder(
        payload,
        doc,
        subtotalMinor,
        currency,
        service.courseId ?? null,
        service.slug,
        service.title,
        registrationKindToProductType(kind),
      )
    }
  }

  if (!checkout) {
    checkout = await createRegistrationOrder(
      payload,
      doc,
      subtotalMinor,
      currency,
      service.courseId ?? null,
      service.slug,
      service.title,
      registrationKindToProductType(kind),
    )
  }

  const checkoutStudent = await loadLinkedStudent(payload, doc)
  const hosted = await attachHostedCheckoutToOrder(payload, checkoutStudent, checkout, {
    hypFetch: input.hypFetch,
    registrationRequestId: requestId,
  })

  const orderDoc = await loadOrderByReference(payload, checkout.orderReference)
  await payload.update({
    collection: REGISTRATION_REQUESTS_COLLECTION,
    id: requestId,
    data: {
      linkedOrder: orderDoc?.id,
      paymentLinkUrl: hosted.checkoutUrl,
    },
    overrideAccess: true,
    context: COMMERCE_CTX,
  })

  const settled =
    orderDoc ??
    (await loadOrderByReference(payload, checkout.orderReference))
  const totalMinor = settled?.totalMinor ?? checkout.totalMinor
  const discountMinor = settled?.discountMinor ?? 0
  const orderSubtotal = settled?.subtotalMinor ?? subtotalMinor

  if (settled) {
    assertOrderMatchesAuthoritativeCharge(settled, charge)
  }

  // Validate that the checkout URL is from a trusted Hyp origin
  try {
    const validatedUrl = validatePaymentCheckoutUrl(hosted.checkoutUrl)
    if (validatedUrl !== hosted.checkoutUrl) {
      throw new RegistrationPaymentError(
        'Payment provider returned malformed checkout URL.',
        'invalid_checkout_url',
        500,
      )
    }
  } catch (err) {
    if (err instanceof PaymentUrlValidationError) {
      throw new RegistrationPaymentError(
        `Payment provider returned invalid checkout URL: ${err.message}`,
        'invalid_checkout_url',
        500,
      )
    }
    throw err
  }

  return {
    checkoutUrl: hosted.checkoutUrl,
    orderReference: checkout.orderReference,
    totalMinor,
    discountMinor,
    subtotalMinor: orderSubtotal,
    paymentId: hosted.paymentId,
  }
}
