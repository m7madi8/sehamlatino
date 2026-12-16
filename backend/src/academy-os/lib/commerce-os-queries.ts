import type { Payload } from 'payload'
import type { Where } from 'payload'

import {
  COMMERCE_INVOICES_COLLECTION,
  ENROLLMENTS_COLLECTION,
  NOTIFICATION_OUTBOX_COLLECTION,
  ORDERS_COLLECTION,
  PAYMENTS_COLLECTION,
  PRIVATE_LESSON_REQUESTS_COLLECTION,
  SECURITY_AUDIT_COLLECTION,
  STUDENTS_COLLECTION,
} from '@/lib/constants'
import { buildCommerceInvoicePublicUrl } from '@/services/commerce-invoice'
import type { Payment } from '@/payload-types'

export type PaymentTimelineEntry = {
  at: string
  kind: 'created' | 'status' | 'verification' | 'audit'
  labelKey: string
  detail?: string
}

export async function loadPaymentsForStudent(payload: Payload, studentId: number, limit = 20) {
  const orders = await payload.find({
    collection: ORDERS_COLLECTION,
    where: { student: { equals: studentId } },
    limit: 100,
    depth: 0,
    overrideAccess: true,
  })
  const orderIds = orders.docs.map((o) => o.id)
  if (orderIds.length === 0) return { docs: [] as Payment[], totalDocs: 0 }

  return payload.find({
    collection: PAYMENTS_COLLECTION,
    where: { order: { in: orderIds } },
    sort: '-createdAt',
    limit,
    depth: 1,
    overrideAccess: true,
  })
}

export async function loadOrderInvoice(payload: Payload, orderId: number) {
  const res = await payload.find({
    collection: COMMERCE_INVOICES_COLLECTION,
    where: { order: { equals: orderId } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const doc = res.docs[0]
  if (!doc?.accessToken) return null
  return {
    id: doc.id,
    invoiceNumber: doc.invoiceNumber,
    issuedAt: doc.issuedAt,
    publicUrl: buildCommerceInvoicePublicUrl(doc.accessToken),
  }
}

export async function loadOrderNotifications(payload: Payload, orderReference: string) {
  const prefix = `order_confirmation:${orderReference}`
  const paymentRef = `payment_confirmation:${orderReference}`
  const invoiceRef = `invoice_email:${orderReference}`
  const accessRef = `course_access_granted:${orderReference}`

  return payload.find({
    collection: NOTIFICATION_OUTBOX_COLLECTION,
    where: {
      or: [
        { eventReference: { equals: prefix } },
        { eventReference: { equals: paymentRef } },
        { eventReference: { equals: invoiceRef } },
        { eventReference: { equals: accessRef } },
      ],
    },
    sort: '-createdAt',
    limit: 10,
    overrideAccess: true,
  })
}

export async function loadPurchaseEnrollment(payload: Payload, orderReference: string, studentId: number) {
  const sourceRef = `purchase:order:${orderReference}`
  const res = await payload.find({
    collection: ENROLLMENTS_COLLECTION,
    where: {
      and: [
        { student: { equals: studentId } },
        { sourceReference: { equals: sourceRef } },
      ],
    },
    limit: 1,
    depth: 1,
    locale: 'all',
    overrideAccess: true,
  })
  return res.docs[0] ?? null
}

export async function loadPrivateLessonRequestsForStudent(payload: Payload, studentId: number, email: string) {
  const normalized = email.trim().toLowerCase()
  return payload.find({
    collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
    where: {
      or: [
        { linkedStudent: { equals: studentId } },
        {
          and: [{ email: { equals: normalized } }, { linkedStudent: { exists: false } }],
        },
      ],
    },
    sort: '-createdAt',
    limit: 15,
    depth: 0,
    overrideAccess: true,
  })
}

export function buildPaymentTimeline(
  payment: Payment,
  auditRows: { event: string; createdAt: string; metadata?: unknown }[],
): PaymentTimelineEntry[] {
  const entries: PaymentTimelineEntry[] = [
    {
      at: payment.createdAt,
      kind: 'created',
      labelKey: 'paymentTimelineCreated',
      detail: payment.provider ?? undefined,
    },
  ]

  if (payment.status !== 'initiated') {
    entries.push({
      at: payment.updatedAt,
      kind: 'status',
      labelKey: 'paymentTimelineStatus',
      detail: payment.status,
    })
  }

  if (payment.verificationStatus === 'verified' && payment.verifiedAt) {
    entries.push({
      at: payment.verifiedAt,
      kind: 'verification',
      labelKey: 'paymentTimelineVerified',
      detail: payment.providerTransactionReference ?? undefined,
    })
  } else if (payment.verificationStatus === 'failed') {
    entries.push({
      at: payment.updatedAt,
      kind: 'verification',
      labelKey: 'paymentTimelineVerificationFailed',
    })
  }

  for (const row of auditRows) {
    entries.push({
      at: row.createdAt,
      kind: 'audit',
      labelKey: row.event === 'payment_verified' ? 'paymentTimelineAuditVerified' : 'paymentTimelineAuditEvent',
      detail: row.event,
    })
  }

  return entries.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime())
}

export async function loadPaymentAuditTrail(payload: Payload, paymentId: number, orderId?: number) {
  const or: Where[] = [
    {
      and: [{ subjectType: { equals: 'payment' } }, { subjectId: { equals: String(paymentId) } }],
    },
  ]
  if (orderId) {
    or.push({
      and: [{ subjectType: { equals: 'order' } }, { subjectId: { equals: String(orderId) } }],
    })
  }

  return payload.find({
    collection: SECURITY_AUDIT_COLLECTION,
    where: { or },
    sort: 'createdAt',
    limit: 30,
    overrideAccess: true,
  })
}

export async function resolveStudentByEmail(payload: Payload, email: string) {
  const normalized = email.trim().toLowerCase()
  const res = await payload.find({
    collection: STUDENTS_COLLECTION,
    where: { email: { equals: normalized } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  return res.docs[0] ?? null
}