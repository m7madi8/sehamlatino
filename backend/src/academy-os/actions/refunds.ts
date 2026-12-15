'use server'

import { withStaffPayload } from '@/academy-os/actions/staff'
import { safeRevalidate } from '@/academy-os/lib/revalidate'
import {
  approveRefundRequest,
  createRefundRequest,
  markRefundSubmittedToProvider,
  rejectRefundRequest,
  RefundWorkflowError,
} from '@/services/refund-workflow'

function staffError(err: unknown): never {
  if (err instanceof RefundWorkflowError) throw new Error(err.message)
  throw err
}

export async function refundCreateRequest(input: {
  orderId: number
  amountMinor: number
  reason?: string
}) {
  return withStaffPayload(async ({ payload, user }) => {
    let id = 0
    try {
      id = await createRefundRequest(payload, {
        ...input,
        requestedByUserId: user.id,
      })
    } catch (e) {
      staffError(e)
    }
    safeRevalidate('/os/refunds')
    safeRevalidate('/os/orders')
    safeRevalidate(`/os/orders/${input.orderId}`)
    return { ok: true as const, refundId: id }
  })
}

export async function refundApprove(refundId: number) {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      await approveRefundRequest(payload, refundId, user.id)
    } catch (e) {
      staffError(e)
    }
    safeRevalidate('/os/refunds')
    safeRevalidate('/os/orders')
    safeRevalidate(`/os/refunds/${refundId}`)
    return { ok: true as const }
  })
}

export async function refundReject(refundId: number) {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      await rejectRefundRequest(payload, refundId, user.id)
    } catch (e) {
      staffError(e)
    }
    safeRevalidate('/os/refunds')
    safeRevalidate('/os/orders')
    safeRevalidate(`/os/refunds/${refundId}`)
    return { ok: true as const }
  })
}

export async function refundMarkSubmitted(refundId: number) {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      await markRefundSubmittedToProvider(payload, refundId, user.id)
    } catch (e) {
      staffError(e)
    }
    safeRevalidate('/os/refunds')
    safeRevalidate('/os/orders')
    safeRevalidate(`/os/refunds/${refundId}`)
    return { ok: true as const }
  })
}