import type { Payload } from 'payload'

import { ORDERS_COLLECTION, PAYMENTS_COLLECTION, REFUNDS_COLLECTION } from '@/lib/constants'
import type { DisplayCurrency } from '@/lib/catalog-currency'
import { isDisplayCurrency } from '@/lib/catalog-currency'
import { resolveStudentOrderPaymentState } from '@/lib/student-order-payment-state'
import { recordSecurityAudit } from '@/services/audit-log'

export class RefundWorkflowError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RefundWorkflowError'
  }
}

async function loadOrderForRefund(payload: Payload, orderId: number) {
  const order = await payload
    .findByID({ collection: ORDERS_COLLECTION, id: orderId, depth: 0, overrideAccess: true })
    .catch(() => null)
  if (!order) throw new RefundWorkflowError('Order not found.')
  const paymentState = await resolveStudentOrderPaymentState(payload, order)
  if (!paymentState.paymentSettled) {
    throw new RefundWorkflowError('Refunds require a verified, settled payment.')
  }
  return order
}

export async function createRefundRequest(
  payload: Payload,
  input: {
    orderId: number
    amountMinor: number
    reason?: string
    requestedByUserId: number
  },
): Promise<number> {
  const order = await loadOrderForRefund(payload, input.orderId)
  if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) {
    throw new RefundWorkflowError('Refund amount must be a positive integer in minor units.')
  }
  if (input.amountMinor > Number(order.totalMinor ?? 0)) {
    throw new RefundWorkflowError('Refund amount cannot exceed the order total.')
  }
  const currency = order.currency
  if (!currency || !isDisplayCurrency(currency)) {
    throw new RefundWorkflowError('Order currency is invalid for refunds.')
  }

  const open = await payload.find({
    collection: REFUNDS_COLLECTION,
    where: {
      and: [
        { order: { equals: input.orderId } },
        { status: { in: ['requested', 'approved', 'submitted'] } },
      ],
    },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  if (open.docs.length > 0) {
    throw new RefundWorkflowError('This order already has an open refund request.')
  }

  const payments = await payload.find({
    collection: PAYMENTS_COLLECTION,
    where: {
      and: [{ order: { equals: input.orderId } }, { verificationStatus: { equals: 'verified' } }],
    },
    limit: 1,
    sort: '-verifiedAt',
    depth: 0,
    overrideAccess: true,
  })
  const payment = payments.docs[0]

  const refund = await payload.create({
    collection: REFUNDS_COLLECTION,
    data: {
      order: input.orderId,
      payment: payment?.id,
      amountMinor: input.amountMinor,
      currency: currency as DisplayCurrency,
      status: 'requested',
      reason: input.reason?.trim() || undefined,
      requestedBy: input.requestedByUserId,
    },
    overrideAccess: true,
    context: { refundWorkflow: true },
  })

  await recordSecurityAudit(payload, 'refund_requested', {
    actorType: 'admin',
    actorId: input.requestedByUserId,
    subjectType: 'order',
    subjectId: input.orderId,
    metadata: { refundId: refund.id, amountMinor: input.amountMinor },
  })

  return refund.id
}

export async function approveRefundRequest(
  payload: Payload,
  refundId: number,
  approvedByUserId: number,
): Promise<void> {
  await payload.update({
    collection: REFUNDS_COLLECTION,
    id: refundId,
    data: { status: 'approved', approvedBy: approvedByUserId },
    overrideAccess: true,
    context: { refundStaffWorkflow: true },
  })
}

export async function rejectRefundRequest(
  payload: Payload,
  refundId: number,
  approvedByUserId: number,
): Promise<void> {
  await payload.update({
    collection: REFUNDS_COLLECTION,
    id: refundId,
    data: { status: 'rejected', approvedBy: approvedByUserId },
    overrideAccess: true,
    context: { refundStaffWorkflow: true },
  })
}

export async function markRefundSubmittedToProvider(
  payload: Payload,
  refundId: number,
  staffUserId: number,
): Promise<void> {
  const refund = await payload.findByID({
    collection: REFUNDS_COLLECTION,
    id: refundId,
    depth: 0,
    overrideAccess: true,
  })
  await payload.update({
    collection: REFUNDS_COLLECTION,
    id: refundId,
    data: { status: 'submitted' },
    overrideAccess: true,
    context: { refundStaffWorkflow: true },
  })
  const orderId = typeof refund.order === 'object' ? refund.order?.id : refund.order
  await recordSecurityAudit(payload, 'refund_requested', {
    actorType: 'admin',
    actorId: staffUserId,
    subjectType: 'order',
    subjectId: orderId,
    metadata: { refundId, action: 'marked_submitted' },
  })
}

/**
 * Provider-confirmed refund only — may update order payment status when Hyp/doc flow exists.
 * Phase 2F: no live Hyp refund API call; used in tests / future provider callbacks.
 */
export async function confirmRefundFromProvider(
  payload: Payload,
  refundId: number,
  input: { providerRefundReference: string },
): Promise<void> {
  const ref = input.providerRefundReference.trim()
  if (!ref) throw new RefundWorkflowError('Provider refund reference is required.')

  const refund = await payload.findByID({
    collection: REFUNDS_COLLECTION,
    id: refundId,
    depth: 0,
    overrideAccess: true,
  })
  if (refund.status !== 'submitted' && refund.status !== 'approved') {
    throw new RefundWorkflowError('Refund must be approved or submitted before provider confirmation.')
  }

  await payload.update({
    collection: REFUNDS_COLLECTION,
    id: refundId,
    data: {
      status: 'confirmed',
      providerRefundReference: ref,
      completedAt: new Date().toISOString(),
    },
    overrideAccess: true,
    context: { commerceSystem: true },
  })

  const orderId = typeof refund.order === 'object' ? refund.order.id : refund.order
  if (orderId) {
    await payload.update({
      collection: ORDERS_COLLECTION,
      id: orderId,
      data: { paymentStatus: 'refunded' },
      overrideAccess: true,
      context: { commerceSystem: true },
    })
  }

  await recordSecurityAudit(payload, 'refund_confirmed', {
    actorType: 'system',
    subjectType: 'order',
    subjectId: orderId,
    metadata: { refundId, providerRefundReference: ref },
  })
}