import { normalizePromoCode } from '@/lib/promo-code'

/** Seeded staff checkout code — may redeem a private catalog course for production smoke tests. */
export const STAFF_TEST_PROMO_CODE = 'MOHAMED100' as const

export const STAFF_TEST_PROMO_COURSE_SLUG = 'bachata-lady-style' as const

/**
 * Server-only allowance: MOHAMED100 + bachata-lady-style may bypass public visibility.
 * Promo row must still exist, be enabled, and be 100% (enforced later in promo-checkout).
 */
export function isStaffTestPrivatePromoCheckout(
  promoCode: string,
  courseSlug: string,
): boolean {
  const normalized = normalizePromoCode(promoCode)
  const slug = courseSlug.trim().toLowerCase()
  return normalized === STAFF_TEST_PROMO_CODE && slug === STAFF_TEST_PROMO_COURSE_SLUG
}