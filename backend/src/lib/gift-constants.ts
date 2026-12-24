export const GIFT_PRODUCTS_COLLECTION = 'gift-products' as const
export const GIFT_VOUCHERS_COLLECTION = 'gift-vouchers' as const
export const NOTIFICATION_OUTBOX_COLLECTION = 'notification-outbox' as const

export const GIFT_TYPES = ['private_lesson', 'studio_course', 'online_course'] as const
export type GiftType = (typeof GIFT_TYPES)[number]

export const GIFT_PRODUCT_STATUSES = ['draft', 'published', 'archived'] as const

export const GIFT_FULFILLMENT_MODES = [
  'digital_course',
  'manual_private',
  'manual_studio',
] as const
export type GiftFulfillmentMode = (typeof GIFT_FULFILLMENT_MODES)[number]

/** Maps approved modal `giftProgram` radio values to catalog slugs. */
export const GIFT_MODAL_SLUG_MAP: Record<string, string> = {
  'private-lesson': 'private-lesson-gift',
  'in-person-course': 'studio-course-gift',
  'online-course': 'online-course-gift',
}

export const GIFT_VOUCHER_STATUSES = [
  'pending_payment',
  'issued',
  'redeemed',
  'awaiting_scheduling',
  'fulfilled',
  'expired',
  'revoked',
  'cancelled',
] as const
export type GiftVoucherStatus = (typeof GIFT_VOUCHER_STATUSES)[number]

/** WhatsApp delivery lifecycle for the recipient gift link (Meta Cloud API template). */
export const GIFT_WHATSAPP_STATUSES = [
  'pending',
  'queued',
  'sent',
  'failed',
  'disabled',
  'skipped',
  'not_configured',
] as const
export type GiftWhatsAppStatus = (typeof GIFT_WHATSAPP_STATUSES)[number]

/** Default voucher validity after paid issuance. */
export const GIFT_VOUCHER_VALIDITY_DAYS = 365

export const GIFT_COORDINATION_STATUSES = ['pending', 'coordinating', 'scheduled'] as const
export type GiftCoordinationStatus = (typeof GIFT_COORDINATION_STATUSES)[number]

export const NOTIFICATION_TYPES = [
  'email_verify',
  'password_reset',
  'order_confirmation',
  'course_access_granted',
  'gift_purchase_confirmation',
  'gift_delivery',
  'gift_redemption_confirmation',
  'admin_alert',
  'private_lesson_request_received',
  'private_lesson_request_approved',
  'private_lesson_request_rejected',
  'registration_request_received',
  'registration_payment_link',
  'registration_rejected',
  'payment_confirmation',
  'invoice_email',
] as const
export type NotificationType = (typeof NOTIFICATION_TYPES)[number]

export const NOTIFICATION_STATUSES = [
  'queued',
  'processing',
  'sent',
  'failed',
  'not_configured',
] as const

export const ORDER_PRODUCT_TYPES_GIFT = ['gift_product'] as const