import type { Payload, PayloadRequest } from 'payload'

import { SECURITY_AUDIT_COLLECTION } from '@/lib/constants'

export type AuditEvent =
  | 'admin_created'
  | 'admin_role_changed'
  | 'student_registered'
  | 'student_suspended'
  | 'student_reactivated'
  | 'student_password_changed'
  | 'student_login'
  | 'student_logout'
  | 'oauth_login'
  | 'course_created'
  | 'course_published'
  | 'course_archived'
  | 'course_price_changed'
  | 'course_access_policy_changed'
  | 'lesson_published'
  | 'lesson_video_reference_changed'
  | 'lesson_video_metadata_synced'
  | 'enrollment_granted'
  | 'enrollment_extended'
  | 'enrollment_revoked'
  | 'enrollment_reactivated'
  | 'order_created'
  | 'order_cancelled'
  | 'order_expired'
  | 'payment_state_changed'
  | 'payment_verified'
  | 'payment_merchant_verified_settlement'
  | 'fulfillment_completed'
  | 'refund_requested'
  | 'refund_confirmed'
  | 'academy_settings_updated'
  | 'gift_product_created'
  | 'gift_product_updated'
  | 'gift_voucher_issued'
  | 'gift_voucher_redeemed'
  | 'gift_voucher_revoked'
  | 'gift_manual_fulfillment_started'
  | 'gift_manual_fulfillment_completed'
  | 'notification_retry_requested'
  | 'private_lesson_request_created'
  | 'private_lesson_request_review_started'
  | 'private_lesson_request_contacted'
  | 'private_lesson_request_status_changed'
  | 'private_lesson_request_approved'
  | 'private_lesson_request_rejected'
  | 'private_lesson_request_internal_notes_updated'
  | 'private_lesson_request_agreement_updated'
  | 'private_lesson_request_approval_amended'
  | 'registration_request_created'
  | 'registration_request_internal_notes_updated'
  | 'registration_request_status_changed'
  | 'registration_request_approved'
  | 'registration_request_rejected'

export async function recordSecurityAudit(
  payload: Payload,
  event: AuditEvent,
  details: {
    actorType?: 'system' | 'admin' | 'student'
    actorId?: number | string
    subjectType?:
      | 'user'
      | 'student'
      | 'course'
      | 'lesson'
      | 'enrollment'
      | 'order'
      | 'payment'
      | 'gift_voucher'
      | 'gift_product'
      | 'private_lesson_request'
      | 'registration_request'
    subjectId?: number | string
    metadata?: Record<string, string | number | boolean | null>
  },
  /** When called from a Payload hook mid-transaction, pass the hook `req` to avoid a second pool connection. */
  req?: PayloadRequest,
): Promise<void> {
  try {
    await payload.create({
      collection: SECURITY_AUDIT_COLLECTION,
      data: {
        event,
        actorType: details.actorType ?? 'system',
        actorId: details.actorId != null ? String(details.actorId) : undefined,
        subjectType: details.subjectType,
        subjectId: details.subjectId != null ? String(details.subjectId) : undefined,
        metadata: details.metadata,
      },
      overrideAccess: true,
      ...(req ? { req } : {}),
    })
  } catch (err) {
    payload.logger.error({ err, msg: 'Failed to write security audit log' })
  }
}