import type { Payload } from 'payload'

import {
  classifyOrderJourneyFromOrder,
  isPublicOrderReference,
  loadOrderForHypReturn,
  type HypReturnJourney,
} from '@/lib/hyp-return-routing'
import { parseCheckoutReturnLocale, type CheckoutReturnLocale } from '@/lib/checkout-return-locale'
import {
  ACADEMY_API_BASE,
  COMMERCE_INVOICES_COLLECTION,
  ENROLLMENTS_COLLECTION,
  PAYMENTS_COLLECTION,
  REGISTRATION_REQUESTS_COLLECTION,
} from '@/lib/constants'
import { NOTIFICATION_OUTBOX_COLLECTION } from '@/lib/gift-constants'
import type { PaymentVerificationStatus } from '@/lib/commerce-constants'
import {
  getEffectiveEnrollmentStatus,
  hasLearningAccess,
  type EnrollmentTimestamps,
} from '@/lib/enrollment-lifecycle'
import { resolveStudentOrderPaymentState } from '@/lib/student-order-payment-state'
import type { Order } from '@/payload-types'

export type HypReturnInvoiceDeliveryStatus =
  | 'none'
  | 'queued'
  | 'processing'
  | 'sent'
  | 'failed'
  | 'not_configured'

export type HypReturnViewDto = {
  journey: HypReturnJourney
  locale: CheckoutReturnLocale
  orderReference: string
  orderStatus: string | null
  paymentStatus: string | null
  fulfillmentStatus: string | null
  paymentSettled: boolean
  paymentVerificationStatus: PaymentVerificationStatus | null
  orderExpired: boolean
  serviceTitle: string | null
  requestReference: string | null
  registrationStatus: string | null
  /** Order total in minor units — public once return page has order ref. */
  amountMinor: number | null
  currency: string | null
  /** Server-verified settlement instant (ISO), when paymentSettled. */
  paidAt: string | null
  invoiceDownloadPath: string | null
  invoiceDeliveryStatus: HypReturnInvoiceDeliveryStatus
  libraryAccessAvailable: boolean
}

async function invoiceMetaForOrder(
  payload: Payload,
  order: Order,
  paymentSettled: boolean,
): Promise<{ invoiceDownloadPath: string | null; invoiceDeliveryStatus: HypReturnInvoiceDeliveryStatus }> {
  if (!paymentSettled) {
    return { invoiceDownloadPath: null, invoiceDeliveryStatus: 'none' }
  }
  const invoices = await payload.find({
    collection: COMMERCE_INVOICES_COLLECTION,
    where: { order: { equals: order.id } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const invoice = invoices.docs[0]
  if (!invoice?.accessToken) {
    return { invoiceDownloadPath: null, invoiceDeliveryStatus: 'none' }
  }
  const invoiceDownloadPath = `${ACADEMY_API_BASE}/invoices/${encodeURIComponent(invoice.accessToken)}?format=pdf`
  const outbox = await payload.find({
    collection: NOTIFICATION_OUTBOX_COLLECTION,
    where: { eventReference: { equals: `invoice_email:${order.orderReference}` } },
    sort: '-createdAt',
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const row = outbox.docs[0]
  let invoiceDeliveryStatus: HypReturnInvoiceDeliveryStatus = 'none'
  if (row) {
    const st = String(row.status || '')
    if (st === 'sent') invoiceDeliveryStatus = 'sent'
    else if (st === 'processing') invoiceDeliveryStatus = 'processing'
    else if (st === 'queued') invoiceDeliveryStatus = 'queued'
    else if (st === 'failed') invoiceDeliveryStatus = 'failed'
    else if (st === 'not_configured') invoiceDeliveryStatus = 'not_configured'
    else invoiceDeliveryStatus = 'queued'
  }
  return { invoiceDownloadPath, invoiceDeliveryStatus }
}

async function libraryAccessForOrder(payload: Payload, order: Order, paymentSettled: boolean): Promise<boolean> {
  if (!paymentSettled) return false
  const journey = classifyOrderJourneyFromOrder(order)
  if (journey !== 'recorded_course') return false
  const studentId =
    order.student != null ? (typeof order.student === 'object' ? order.student.id : order.student) : null
  const courseId = order.items?.[0]?.course
    ? typeof order.items[0].course === 'object'
      ? order.items[0].course.id
      : order.items[0].course
    : null
  if (studentId == null || courseId == null) return false
  const rows = await payload.find({
    collection: ENROLLMENTS_COLLECTION,
    where: {
      and: [{ student: { equals: studentId } }, { course: { equals: courseId } }],
    },
    sort: '-updatedAt',
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const en = rows.docs[0]
  if (!en) return false
  const effective = getEffectiveEnrollmentStatus(en as unknown as EnrollmentTimestamps, new Date())
  return hasLearningAccess(effective)
}

async function registrationMeta(
  payload: Payload,
  order: Order,
): Promise<{
  requestReference: string | null
  registrationStatus: string | null
  preferredLocale: CheckoutReturnLocale | null
}> {
  if (order.registrationRequest == null) {
    return { requestReference: null, registrationStatus: null, preferredLocale: null }
  }
  const regId =
    typeof order.registrationRequest === 'object' ? order.registrationRequest.id : order.registrationRequest
  try {
    const reg = await payload.findByID({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      id: regId,
      depth: 0,
      overrideAccess: true,
    })
    return {
      requestReference: reg.requestReference ?? null,
      registrationStatus: reg.status ?? null,
      preferredLocale: parseCheckoutReturnLocale(reg.preferredLocale),
    }
  } catch {
    return { requestReference: null, registrationStatus: null, preferredLocale: null }
  }
}

function resolveViewLocale(
  order: Order | null,
  regPreferred: CheckoutReturnLocale | null,
): CheckoutReturnLocale {
  const snap = order?.customerSnapshot as { preferredLocale?: unknown } | null | undefined
  if (snap?.preferredLocale != null) return parseCheckoutReturnLocale(snap.preferredLocale)
  if (regPreferred) return regPreferred
  return 'ar'
}

export async function buildHypReturnView(
  payload: Payload,
  orderReferenceRaw: string,
): Promise<HypReturnViewDto | null> {
  const orderReference = orderReferenceRaw.trim()
  if (!isPublicOrderReference(orderReference)) return null

  const order = await loadOrderForHypReturn(payload, orderReference)
  if (!order) return null

  const journey = classifyOrderJourneyFromOrder(order)
  const paymentState = await resolveStudentOrderPaymentState(payload, order)
  const proofPay = await payload.find({
    collection: PAYMENTS_COLLECTION,
    where: {
      and: [
        { order: { equals: order.id } },
        {
          or: [
            { verificationStatus: { equals: 'verified' } },
            { verificationStatus: { equals: 'merchant_verified' } },
          ],
        },
      ],
    },
    sort: '-verifiedAt',
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const reg =
    journey === 'registration'
      ? await registrationMeta(payload, order)
      : { requestReference: null, registrationStatus: null, preferredLocale: null }
  const firstItem = order.items?.[0]
  const locale = resolveViewLocale(order, reg.preferredLocale)
  const totalMinor =
    typeof order.totalMinor === 'number' ? order.totalMinor : Number(order.totalMinor ?? NaN)
  const amountMinor = Number.isFinite(totalMinor) ? totalMinor : null
  const paidAt =
    paymentState.paymentSettled && proofPay.docs[0]?.verifiedAt
      ? String(proofPay.docs[0].verifiedAt)
      : paymentState.paymentSettled && order.updatedAt
        ? String(order.updatedAt)
        : null
  const invoiceMeta = await invoiceMetaForOrder(payload, order, paymentState.paymentSettled)
  const libraryAccessAvailable = await libraryAccessForOrder(payload, order, paymentState.paymentSettled)

  return {
    journey,
    locale,
    orderReference: order.orderReference,
    orderStatus: order.orderStatus ?? null,
    paymentStatus: order.paymentStatus ?? null,
    fulfillmentStatus: order.fulfillmentStatus ?? null,
    paymentSettled: paymentState.paymentSettled,
    paymentVerificationStatus: paymentState.paymentVerificationStatus,
    orderExpired: paymentState.orderExpired,
    serviceTitle: firstItem?.titleSnapshot ?? null,
    requestReference: reg.requestReference,
    registrationStatus: reg.registrationStatus,
    amountMinor,
    currency: order.currency ? String(order.currency) : null,
    paidAt,
    invoiceDownloadPath: invoiceMeta.invoiceDownloadPath,
    invoiceDeliveryStatus: invoiceMeta.invoiceDeliveryStatus,
    libraryAccessAvailable,
  }
}