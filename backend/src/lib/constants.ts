export const STUDENTS_COLLECTION = 'students' as const
export const USERS_COLLECTION = 'users' as const
export const SECURITY_AUDIT_COLLECTION = 'security-audit-logs' as const

export const ADMIN_ROLES = ['owner', 'admin'] as const
export type AdminRole = (typeof ADMIN_ROLES)[number]

export const STUDENT_ACCOUNT_STATUSES = ['active', 'suspended'] as const
export type StudentAccountStatus = (typeof STUDENT_ACCOUNT_STATUSES)[number]

/** Payload cookie prefix → `{prefix}-token` HttpOnly cookie */
export const STUDENT_COOKIE_PREFIX = 'seham-student'
export const ADMIN_COOKIE_PREFIX = 'seham-admin'

/** Stateless student JWT lifetime (seconds). Payload `tokenExpiration` on Students collection. */
export const STUDENT_SESSION_TTL_SECONDS = 60 * 60 * 24 * 30

/** Sliding renewal: re-issue cookie when remaining lifetime falls below this (seconds). */
export const STUDENT_SESSION_RENEW_IF_REMAINING_LT_SECONDS = 60 * 60 * 24 * 7

export const ACADEMY_API_BASE = '/api/academy/v1'

export const COURSES_COLLECTION = 'courses' as const
export const LESSONS_COLLECTION = 'lessons' as const
export const ENROLLMENTS_COLLECTION = 'enrollments' as const
export const LESSON_PROGRESS_COLLECTION = 'lesson-progress' as const
export const GIFT_PRODUCTS_COLLECTION = 'gift-products' as const
export const GIFT_VOUCHERS_COLLECTION = 'gift-vouchers' as const
export const NOTIFICATION_OUTBOX_COLLECTION = 'notification-outbox' as const

export const ORDERS_COLLECTION = 'orders' as const
export const PAYMENTS_COLLECTION = 'payments' as const
export const REFUNDS_COLLECTION = 'refunds' as const
export const COMMERCE_INVOICES_COLLECTION = 'commerce-invoices' as const
export const CHECKOUT_IDEMPOTENCY_COLLECTION = 'checkout-idempotency' as const
export const PROMO_CODES_COLLECTION = 'promo-codes' as const
export const PROMO_REDEMPTIONS_COLLECTION = 'promo-redemptions' as const
export const PRIVATE_LESSON_OFFERINGS_COLLECTION = 'private-lesson-offerings' as const
export const PRIVATE_LESSON_REQUESTS_COLLECTION = 'private-lesson-requests' as const
export const SERVICE_OFFERINGS_COLLECTION = 'service-offerings' as const
export const REGISTRATION_REQUESTS_COLLECTION = 'registration-requests' as const

export const PUBLIC_CATALOG_STATUSES = ['published', 'coming_soon'] as const