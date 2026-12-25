import { describe, expect, it } from 'vitest'

import { isPrivateLessonReviewPending } from '@/lib/private-lesson-constants'
import { isRegistrationReviewPending } from '@/lib/registration-constants'
import {
  assertPrivateLessonRequestDeletable,
  assertRegistrationRequestDeletable,
  PendingRequestDeleteError,
} from '@/services/pending-request-delete'

describe('pending request delete guards', () => {
  it('flags review-pending registration statuses', () => {
    expect(isRegistrationReviewPending('new')).toBe(true)
    expect(isRegistrationReviewPending('under_review')).toBe(true)
    expect(isRegistrationReviewPending('accepted')).toBe(false)
    expect(isRegistrationReviewPending('rejected')).toBe(false)
  })

  it('flags review-pending private lesson statuses', () => {
    expect(isPrivateLessonReviewPending('new')).toBe(true)
    expect(isPrivateLessonReviewPending('under_review')).toBe(true)
    expect(isPrivateLessonReviewPending('contacted')).toBe(false)
    expect(isPrivateLessonReviewPending('rejected')).toBe(false)
  })

  it('rejects deleting non-pending registration requests', async () => {
    const payload = { find: async () => ({ docs: [] }) } as never
    await expect(
      assertRegistrationRequestDeletable(payload, {
        id: 1,
        status: 'rejected',
        linkedOrder: null,
        paymentLinkUrl: null,
      } as never),
    ).rejects.toBeInstanceOf(PendingRequestDeleteError)
  })

  it('rejects registration delete when payment link exists', async () => {
    const payload = { find: async () => ({ docs: [] }) } as never
    await expect(
      assertRegistrationRequestDeletable(payload, {
        id: 1,
        status: 'new',
        linkedOrder: null,
        paymentLinkUrl: 'https://pay.test/link',
      } as never),
    ).rejects.toMatchObject({ code: 'payment_link' })
  })

  it('rejects private lesson delete when already approved in snapshot', async () => {
    const payload = { find: async () => ({ docs: [] }) } as never
    await expect(
      assertPrivateLessonRequestDeletable(payload, {
        id: 2,
        status: 'new',
        approvalSnapshot: { finalPriceMinor: 10000, approvedAt: '2026-01-01T00:00:00.000Z' },
      } as never),
    ).rejects.toBeInstanceOf(PendingRequestDeleteError)
  })
})