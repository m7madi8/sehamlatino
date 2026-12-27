import type { Payload } from 'payload'

import { COMMERCE_INVOICES_COLLECTION, NOTIFICATION_OUTBOX_COLLECTION, ORDERS_COLLECTION } from '@/lib/constants'
import { getEnv } from '@/lib/env'
import type { DisplayCurrency } from '@/lib/catalog-currency'
import { isDisplayCurrency } from '@/lib/catalog-currency'
import { resolveStudentOrderPaymentState } from '@/lib/student-order-payment-state'
import { buildCommerceInvoicePublicUrl } from '@/services/commerce-invoice'
import { normalizeSafePublicUrl } from '@/lib/safe-public-url'
import { enqueueNotification } from '@/services/transactional-email'

type CustomerSnapshot = {
  email?: string
  firstName?: string
  lastName?: string
  checkoutLocale?: string
}

function customerDisplayName(snapshot: CustomerSnapshot | null | undefined): string {
  const parts = [snapshot?.firstName, snapshot?.lastName].filter(Boolean)
  return parts.join(' ').trim() || snapshot?.email || ''
}

function libraryUrlForCourse(slug: string | undefined, locale: 'ar' | 'en'): string | undefined {
  if (!slug) return undefined
  const base = getEnv().FRONTEND_URL.replace(/\/$/, '')
  const prefix = locale === 'en' ? '/en' : ''
  return `${base}${prefix}/library.html`
}

export function resolveCommerceNotificationLocale(
  order: { customerSnapshot?: unknown },
): 'ar' | 'en' {
  const snapshot = order.customerSnapshot as CustomerSnapshot | undefined
  if (snapshot?.checkoutLocale === 'en') return 'en'
  return 'ar'
}

/**
 * Idempotent course-purchase emails. Safe on webhook, return-page, and checkout replay.
 * The receipt is one message. Course access is a second message, and only after entitlement exists.
 * Requires verified settlement; does not mutate payment or enrollment.
 */
export async function ensureCommercePurchaseEmails(
  payload: Payload,
  orderReference: string,
  localeOverride?: 'ar' | 'en',
  options?: { accessGranted?: boolean },
): Promise<{ enqueued: boolean; reason?: string }> {
  const rows = await payload.find({
    collection: ORDERS_COLLECTION,
    where: { orderReference: { equals: orderReference } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const order = rows.docs[0]
  if (!order) return { enqueued: false, reason: 'order_not_found' }

  // Gift orders have their own confirmation flow (gift-notifications.ts) — never "your course is ready".
  if (order.items?.[0]?.productType === 'gift_product') {
    return { enqueued: false, reason: 'gift_order' }
  }

  if (order.registrationRequest) {
    return { enqueued: false, reason: 'registration_order' }
  }

  const paymentState = await resolveStudentOrderPaymentState(payload, order)
  if (!paymentState.paymentSettled) {
    return { enqueued: false, reason: 'not_settled' }
  }

  const snapshot = order.customerSnapshot as CustomerSnapshot | undefined
  const email = snapshot?.email?.trim().toLowerCase()
  if (!email) return { enqueued: false, reason: 'no_customer_email' }

  const locale = localeOverride ?? resolveCommerceNotificationLocale(order)
  const line = order.items?.[0]
  const courseTitle = line?.titleSnapshot
  const courseSlug = line?.slugSnapshot
  const customerName = customerDisplayName(snapshot)
  const currency = order.currency
  const displayCurrency = currency && isDisplayCurrency(currency) ? (currency as DisplayCurrency) : undefined

  const invoice = await payload.find({
    collection: COMMERCE_INVOICES_COLLECTION,
    where: { order: { equals: order.id } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const invoiceDoc = invoice.docs[0]
  const invoiceUrl = invoiceDoc?.accessToken
    ? buildCommerceInvoicePublicUrl(invoiceDoc.accessToken)
    : undefined

  await enqueueNotification(payload, {
    eventReference: `order_confirmation:${orderReference}`,
    notificationType: 'order_confirmation',
    recipient: email,
    locale,
    payloadSummary: {
      customerName,
      courseTitle,
      orderReference,
      invoiceNumber: invoiceDoc?.invoiceNumber,
      invoiceUrl,
      amountMinor: typeof order.totalMinor === 'number' ? order.totalMinor : undefined,
      discountMinor: typeof order.discountMinor === 'number' ? order.discountMinor : undefined,
      currency: displayCurrency,
    },
  })

  if (options?.accessGranted) {
    await enqueueNotification(payload, {
      eventReference: `course_access_granted:${orderReference}`,
      notificationType: 'course_access_granted',
      recipient: email,
      locale,
      payloadSummary: {
        customerName,
        courseTitle,
        orderReference,
        libraryUrl: libraryUrlForCourse(courseSlug, locale),
      },
    })
  }

  return { enqueued: true }
}

/** @deprecated Use ensureCommercePurchaseEmails */
export const enqueueCommercePurchaseEmails = ensureCommercePurchaseEmails

/** Phase 2E+ — invoice only after settlement (same gate as purchase emails). */
export async function enqueueInvoiceEmail(
  payload: Payload,
  input: {
    orderReference: string
    recipient: string
    locale: 'ar' | 'en'
    customerName?: string
    invoiceUrl: string
    invoiceNumber?: string
    amountMinor?: number
    currency?: DisplayCurrency
    issuedAt?: string
    isRegistrationOrder?: boolean
    registrationRequestReference?: string
    productTitle?: string
    packageLabel?: string
  },
): Promise<void> {
  const url = input.invoiceUrl?.trim()
  if (!url) return

  const rows = await payload.find({
    collection: ORDERS_COLLECTION,
    where: { orderReference: { equals: input.orderReference } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const order = rows.docs[0]
  if (!order) return

  const paymentState = await resolveStudentOrderPaymentState(payload, order)
  if (!paymentState.paymentSettled) return

  const eventReference = `invoice_email:${input.orderReference}`
  const payloadSummary = {
    customerName: input.customerName,
    orderReference: input.orderReference,
    invoiceUrl: url,
    invoiceNumber: input.invoiceNumber,
    amountMinor: input.amountMinor,
    currency: input.currency,
    issuedAt: input.issuedAt,
    isRegistrationOrder: input.isRegistrationOrder === true,
    registrationRequestReference: input.registrationRequestReference,
    productTitle: input.productTitle,
    packageLabel: input.packageLabel,
  }

  const existing = await payload.find({
    collection: NOTIFICATION_OUTBOX_COLLECTION,
    where: { eventReference: { equals: eventReference } },
    limit: 1,
    overrideAccess: true,
  })
  const row = existing.docs[0]
  if (row) {
    if (row.status === 'sent') return
    const summary = row.payloadSummary as { invoiceUrl?: string } | null
    const env = getEnv()
    const allowedOrigins = [env.FRONTEND_URL, env.SERVER_URL]
    const storedUrl = summary?.invoiceUrl?.trim()
    const storedUrlAllowed = storedUrl ? normalizeSafePublicUrl(storedUrl, allowedOrigins) : null
    const needsPayloadRepair =
      row.status === 'failed' ||
      row.status === 'not_configured' ||
      !storedUrlAllowed
    if (needsPayloadRepair) {
      await payload.update({
        collection: NOTIFICATION_OUTBOX_COLLECTION,
        id: row.id,
        data: {
          status: 'queued',
          recipient: input.recipient,
          locale: input.locale,
          payloadSummary,
          attemptCount: 0,
          failureReason: null,
          nextAttemptAt: null,
          providerReference: null,
        },
        overrideAccess: true,
      })
      const { scheduleNotificationWorkerKick } = await import('@/lib/notification-worker-kick')
      scheduleNotificationWorkerKick(payload)
    }
    return
  }

  await enqueueNotification(payload, {
    eventReference,
    notificationType: 'invoice_email',
    recipient: input.recipient,
    locale: input.locale,
    payloadSummary,
  })
}