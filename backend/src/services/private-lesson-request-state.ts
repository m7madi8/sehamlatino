import type { PrivateLessonRequestStatus } from '@/lib/private-lesson-constants'

const ALLOWED: Record<PrivateLessonRequestStatus, Set<PrivateLessonRequestStatus>> = {
  new: new Set(['under_review', 'rejected', 'cancelled']),
  under_review: new Set(['contacted', 'rejected', 'cancelled']),
  contacted: new Set(['approved', 'rejected', 'cancelled']),
  approved: new Set(['payment_pending', 'rejected', 'cancelled']),
  /** `paid` is excluded — only {@link PRIVATE_LESSON_PAYMENT_SETTLEMENT_CONTEXT} may set it. */
  payment_pending: new Set(['expired', 'cancelled']),
  paid: new Set(),
  rejected: new Set(),
  expired: new Set(),
  cancelled: new Set(),
}

export function canTransitionPrivateLessonRequest(
  from: PrivateLessonRequestStatus,
  to: PrivateLessonRequestStatus,
): boolean {
  if (from === to) return true
  return ALLOWED[from]?.has(to) ?? false
}

/** Payload `req.context` flag for verified payment settlement (future commerce integration). */
export const PRIVATE_LESSON_PAYMENT_SETTLEMENT_CONTEXT = 'privateLessonPaymentSettlement' as const

export class PrivateLessonRequestStateError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message)
  }
}