import type { OrderProductType } from '@/lib/commerce-constants'

export const SERVICE_OFFERINGS_COLLECTION = 'service-offerings' as const
export const REGISTRATION_REQUESTS_COLLECTION = 'registration-requests' as const

export const SERVICE_OFFERING_STATUSES = ['draft', 'published', 'archived'] as const
export type ServiceOfferingStatus = (typeof SERVICE_OFFERING_STATUSES)[number]

export const SERVICE_OFFERING_KINDS = [
  'in_person_course',
  'in_person_class',
  'self_development',
  'bundle',
] as const
export type ServiceOfferingKind = (typeof SERVICE_OFFERING_KINDS)[number]

export const SERVICE_PRICING_MODES = ['fixed', 'quote_required'] as const
export type ServicePricingMode = (typeof SERVICE_PRICING_MODES)[number]

export const REGISTRATION_SERVICE_KINDS = [
  'online_course',
  'private_lesson_offering',
  'studio_offering',
] as const
export type RegistrationServiceKind = (typeof REGISTRATION_SERVICE_KINDS)[number]

export const REGISTRATION_REQUEST_STATUSES = [
  'new',
  'under_review',
  'accepted',
  'rejected',
  'payment_pending',
  'paid',
  'completed',
] as const
export type RegistrationRequestStatus = (typeof REGISTRATION_REQUEST_STATUSES)[number]

export const TERMINAL_REGISTRATION_STATUSES = new Set<RegistrationRequestStatus>([
  'rejected',
  'completed',
])

/** Staff may delete only before review concludes (approve / reject / payment). */
export const REGISTRATION_REVIEW_PENDING_STATUSES = ['new', 'under_review'] as const
export type RegistrationReviewPendingStatus = (typeof REGISTRATION_REVIEW_PENDING_STATUSES)[number]

export function isRegistrationReviewPending(status: RegistrationRequestStatus): boolean {
  return status === 'new' || status === 'under_review'
}

export const REGISTRATION_WHATSAPP_STATUSES = [
  'not_sent',
  'sent',
  'failed',
  'not_configured',
] as const
export type RegistrationWhatsAppStatus = (typeof REGISTRATION_WHATSAPP_STATUSES)[number]

/** Maps registration service kind → commerce order line product type. */
export function registrationKindToProductType(kind: RegistrationServiceKind): OrderProductType {
  switch (kind) {
    case 'online_course':
      return 'online_course'
    case 'private_lesson_offering':
      return 'private_lesson'
    case 'studio_offering':
      return 'studio_service'
    default:
      return 'studio_service'
  }
}