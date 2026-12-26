import type { Payload } from 'payload'

import {
  COMMERCE_INVOICES_COLLECTION,
  NOTIFICATION_OUTBOX_COLLECTION,
  ORDERS_COLLECTION,
  PRIVATE_LESSON_REQUESTS_COLLECTION,
} from '@/lib/constants'
import { ensureCommercePurchaseEmails } from '@/services/commerce-order-notifications'
import { ensureRegistrationOrderPostPaymentArtifacts } from '@/services/commerce-order-fulfillment'
import { ensurePrivateLessonReceivedNotification } from '@/services/private-lesson-notification-recovery'

const RECEIVED_TYPE_PREFIX = 'private_lesson_request_received:'

function receivedEventReference(requestReference: string): string {
  return `${RECEIVED_TYPE_PREFIX}${requestReference}:received`
}

/**
 * Backfill missing PLR "received" outbox rows without requiring the client to resubmit.
 */
export async function reconcilePrivateLessonReceivedNotifications(
  payload: Payload,
  options?: { limit?: number; lookbackDays?: number },
): Promise<number> {
  const limit = options?.limit ?? 15
  const lookbackDays = options?.lookbackDays ?? 30
  const since = new Date(Date.now() - lookbackDays * 24 * 60 * 60 * 1000).toISOString()

  const requests = await payload.find({
    collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
    where: { createdAt: { greater_than: since } },
    sort: '-createdAt',
    limit,
    depth: 0,
    overrideAccess: true,
  })

  let repaired = 0
  for (const doc of requests.docs) {
    const ref = doc.requestReference
    if (!ref || !doc.email) continue

    const eventReference = receivedEventReference(ref)
    const existing = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: { eventReference: { equals: eventReference } },
      limit: 1,
      overrideAccess: true,
    })
    if (existing.docs[0]) continue

    await ensurePrivateLessonReceivedNotification(payload, {
      id: doc.id,
      requestReference: ref,
      email: doc.email,
      preferredLocale: doc.preferredLocale,
      fullName: doc.fullName,
      offeringSnapshot: doc.offeringSnapshot as { title?: string | null; sessionCount?: number | null } | null,
    })
    repaired += 1
  }
  return repaired
}

/**
 * Backfill commerce purchase emails for fulfilled orders (settlement-gated inside ensure).
 */
export async function reconcileCommercePurchaseNotifications(
  payload: Payload,
  options?: { limit?: number },
): Promise<number> {
  const limit = options?.limit ?? 15
  const orders = await payload.find({
    collection: ORDERS_COLLECTION,
    where: { fulfillmentStatus: { equals: 'fulfilled' } },
    sort: '-updatedAt',
    limit,
    depth: 0,
    overrideAccess: true,
  })

  let repaired = 0
  for (const order of orders.docs) {
    const ref = order.orderReference
    if (!ref) continue
    if (order.items?.[0]?.productType === 'gift_product') continue

    const confirmations = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: {
        or: [
          { eventReference: { equals: `order_confirmation:${ref}` } },
          { eventReference: { equals: `course_access_granted:${ref}` } },
        ],
      },
      limit: 2,
      overrideAccess: true,
    })
    const receipt = confirmations.docs.find((doc) => doc.notificationType === 'order_confirmation')
    const access = confirmations.docs.find((doc) => doc.notificationType === 'course_access_granted')
    const legacyReceipt = receipt?.payloadSummary as { libraryUrl?: string; invoiceUrl?: string } | undefined
    const legacyCourseEmail = Boolean(legacyReceipt?.libraryUrl && !legacyReceipt.invoiceUrl)
    if (receipt && (access || legacyCourseEmail)) continue

    const result = await ensureCommercePurchaseEmails(payload, ref, undefined, {
      accessGranted: !access && !legacyCourseEmail,
    })
    if (result.enqueued) repaired += 1
  }
  return repaired
}

/**
 * Registration / private-lesson orders: invoice row + invoice_email outbox (PDF at send time).
 * Repairs paid orders that fulfilled without post-payment notifications (unsupported_product path).
 */
export async function reconcileRegistrationSettlementInvoices(
  payload: Payload,
  options?: { limit?: number; lookbackDays?: number },
): Promise<number> {
  const limit = options?.limit ?? 20
  const lookbackDays = options?.lookbackDays ?? 60
  const since = new Date(Date.now() - lookbackDays * 24 * 60 * 60 * 1000).toISOString()

  const orders = await payload.find({
    collection: ORDERS_COLLECTION,
    where: {
      and: [
        { paymentStatus: { equals: 'paid' } },
        { registrationRequest: { exists: true } },
        { updatedAt: { greater_than: since } },
      ],
    },
    sort: '-updatedAt',
    limit,
    depth: 0,
    overrideAccess: true,
  })

  let repaired = 0
  for (const order of orders.docs) {
    const ref = order.orderReference
    if (!ref) continue

    const invoice = await payload.find({
      collection: COMMERCE_INVOICES_COLLECTION,
      where: { order: { equals: order.id } },
      limit: 1,
      overrideAccess: true,
    })
    const outbox = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: { eventReference: { equals: `invoice_email:${ref}` } },
      limit: 1,
      overrideAccess: true,
    })
    const row = outbox.docs[0]
    if (
      invoice.docs[0] &&
      row &&
      (row.status === 'sent' ||
        row.status === 'queued' ||
        row.status === 'processing' ||
        (row.status === 'failed' &&
          (row.payloadSummary as { invoiceUrl?: string } | null)?.invoiceUrl?.trim()))
    ) {
      continue
    }

    const result = await ensureRegistrationOrderPostPaymentArtifacts(payload, ref)
    if (result.repaired) repaired += 1
  }
  return repaired
}