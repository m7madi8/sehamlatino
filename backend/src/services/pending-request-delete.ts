import type { Payload } from 'payload'

import { ORDERS_COLLECTION } from '@/lib/constants'
import { isPrivateLessonReviewPending, type PrivateLessonRequestStatus } from '@/lib/private-lesson-constants'
import {
  isRegistrationReviewPending,
  type RegistrationRequestStatus,
} from '@/lib/registration-constants'
import type { PrivateLessonRequest, RegistrationRequest } from '@/payload-types'

export class PendingRequestDeleteError extends Error {
  readonly code: string

  constructor(message: string, code: string) {
    super(message)
    this.name = 'PendingRequestDeleteError'
    this.code = code
  }
}

function relationshipId(value: unknown): number | null {
  if (value == null) return null
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'object' && value !== null && 'id' in value) {
    const id = (value as { id?: unknown }).id
    return typeof id === 'number' && Number.isFinite(id) ? id : null
  }
  return null
}

const UNSAFE_ORDER_PAYMENT_STATUSES = new Set(['processing', 'paid', 'partially_refunded', 'refunded'])

async function assertNoCommerceOrdersForRegistration(
  payload: Payload,
  registrationRequestId: number,
): Promise<void> {
  const orders = await payload.find({
    collection: ORDERS_COLLECTION,
    where: { registrationRequest: { equals: registrationRequestId } },
    limit: 50,
    depth: 0,
    overrideAccess: true,
  })

  if (orders.docs.length === 0) return

  for (const order of orders.docs) {
    const paymentStatus = String(order.paymentStatus ?? '')
    if (UNSAFE_ORDER_PAYMENT_STATUSES.has(paymentStatus)) {
      throw new PendingRequestDeleteError(
        'This request has payment or order activity. Deletion is not allowed.',
        'financial_activity',
      )
    }
  }

  throw new PendingRequestDeleteError(
    'A commerce order exists for this request. Deletion is not allowed.',
    'linked_order',
  )
}

export async function assertRegistrationRequestDeletable(
  payload: Payload,
  doc: RegistrationRequest,
): Promise<void> {
  const status = doc.status as RegistrationRequestStatus
  if (!isRegistrationReviewPending(status)) {
    throw new PendingRequestDeleteError(
      'Only registration requests awaiting review can be deleted.',
      'invalid_status',
    )
  }

  if (relationshipId(doc.linkedOrder) != null) {
    throw new PendingRequestDeleteError('This request has a linked order.', 'linked_order')
  }

  if (doc.paymentLinkUrl?.trim()) {
    throw new PendingRequestDeleteError('A payment link was already issued for this request.', 'payment_link')
  }

  await assertNoCommerceOrdersForRegistration(payload, doc.id)
}

export async function assertPrivateLessonRequestDeletable(
  _payload: Payload,
  doc: PrivateLessonRequest,
): Promise<void> {
  const status = doc.status as PrivateLessonRequestStatus
  if (!isPrivateLessonReviewPending(status)) {
    throw new PendingRequestDeleteError(
      'Only private lesson requests awaiting review can be deleted.',
      'invalid_status',
    )
  }

  const snapshot = doc.approvalSnapshot
  if (snapshot?.finalPriceMinor != null || snapshot?.approvedAt) {
    throw new PendingRequestDeleteError('This request was already approved.', 'invalid_status')
  }
}