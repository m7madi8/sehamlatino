import { LATINO5VIP_PROMO_CODE, isLatino5VipPromoCode } from '@/lib/latino5vip-promo'
import { normalizePromoCode } from '@/lib/promo-code'

export { LATINO5VIP_PROMO_CODE } from '@/lib/latino5vip-promo'

/** Seeded staff checkout code — may redeem a private catalog course for production smoke tests. */
export const STAFF_TEST_PROMO_CODE = 'MOHAMED100' as const

export const STAFF_TEST_PROMO_COURSE_SLUG = 'bachata-lady-style' as const

const PRIVATE_BACHATA_PROMO_CODES = new Set<string>([STAFF_TEST_PROMO_CODE])

/**
 * Server-only allowance: selected promos + bachata-lady-style may bypass public visibility.
 * Promo row must still exist, be enabled, and pass promo-checkout rules.
 */
export function isStaffTestPrivatePromoCheckout(
  promoCode: string,
  courseSlug: string,
): boolean {
  const normalized = normalizePromoCode(promoCode)
  const slug = courseSlug.trim().toLowerCase()
  if (isLatino5VipPromoCode(normalized)) return false
  return PRIVATE_BACHATA_PROMO_CODES.has(normalized) && slug === STAFF_TEST_PROMO_COURSE_SLUG
}