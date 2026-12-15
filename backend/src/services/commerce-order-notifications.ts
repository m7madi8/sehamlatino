import type { Payload } from 'payload'

import { ORDERS_COLLECTION } from '@/lib/constants'
import { getEnv } from '@/lib/env'
import type { DisplayCurrency } from '@/lib/catalog-currency'
import { isDisplayCurrency } from '@/lib/catalog-currency'
import { resolveStudentOrderPaymentState } from '@/lib/student-order-payment-state'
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
 * Idempotent purchase emails — safe after first `fulfilled` or on `already_fulfilled` retry.
 * Requires verified settlement; does not mutate payment or enrollment.
 */
export async function ensureCommercePurchaseEmails(
  payload: Payload,
  orderReference: string,
  localeOverride?: 'ar' | 'en',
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

  await enqueueNotification(payload, {
    eventReference: `order_confirmation:${orderReference}`,
    notificationType: 'order_confirmation',
    recipient: email,
    locale,
    payloadSummary: {
      customerName,
      courseTitle,
      orderReference,
      libraryUrl: libraryUrlForCourse(courseSlug, locale),
    },
  })

  const totalMinor = order.totalMinor
  const currency = order.currency
  if (typeof totalMinor === 'number' && currency && isDisplayCurrency(currency)) {
    await enqueueNotification(payload, {
      eventReference: `payment_confirmation:${orderReference}`,
      notificationType: 'payment_confirmation',
      recipient: email,
      locale,
      payloadSummary: {
        customerName,
        orderReference,
        amountMinor: totalMinor,
        currency: currency as DisplayCurrency,
        productTitle: courseTitle,
        paidAt: order.paidAt ?? new Date().toISOString(),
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

  await enqueueNotification(payload, {
    eventReference: `invoice_email:${input.orderReference}`,
    notificationType: 'invoice_email',
    recipient: input.recipient,
    locale: input.locale,
    payloadSummary: {
      customerName: input.customerName,
      orderReference: input.orderReference,
      invoiceUrl: url,
      invoiceNumber: input.invoiceNumber,
      amountMinor: input.amountMinor,
      currency: input.currency,
      issuedAt: input.issuedAt,
    },
  })
}