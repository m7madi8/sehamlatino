export const PRIVATE_LESSON_OFFERINGS_COLLECTION = 'private-lesson-offerings' as const
export const PRIVATE_LESSON_REQUESTS_COLLECTION = 'private-lesson-requests' as const

export const PRIVATE_LESSON_OFFERING_STATUSES = ['draft', 'published', 'archived'] as const
export type PrivateLessonOfferingStatus = (typeof PRIVATE_LESSON_OFFERING_STATUSES)[number]

export const PRIVATE_LESSON_REQUEST_STATUSES = [
  'new',
  'under_review',
  'contacted',
  'approved',
  'payment_pending',
  'paid',
  'rejected',
  'expired',
  'cancelled',
] as const
export type PrivateLessonRequestStatus = (typeof PRIVATE_LESSON_REQUEST_STATUSES)[number]

export const TERMINAL_PRIVATE_LESSON_REQUEST_STATUSES = new Set<PrivateLessonRequestStatus>([
  'paid',
  'rejected',
  'expired',
  'cancelled',
])

export const PRIVATE_LESSON_REVIEW_PENDING_STATUSES = ['new', 'under_review'] as const

export function isPrivateLessonReviewPending(status: PrivateLessonRequestStatus): boolean {
  return status === 'new' || status === 'under_review'
}

/**
 * Upper bound for staff-approved private-lesson prices (minor units, e.g. agorot).
 * ₪500,000 — far above realistic coaching packages; blocks overflow / fat-finger edits
 * while staying below `numeric(20,0)` and `Number.MAX_SAFE_INTEGER`.
 */
export const PRIVATE_LESSON_MAX_PRICE_MINOR = 50_000_000