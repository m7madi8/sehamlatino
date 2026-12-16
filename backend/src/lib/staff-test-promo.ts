import { normalizePromoCode } from '@/lib/promo-code'

/** Seeded staff checkout code — may redeem a private catalog course for production smoke tests. */
export const STAFF_TEST_PROMO_CODE = 'MOHAMED100' as const

/** Fixed final price VIP checkout on private Bachata catalog row. */
export const LATINO5VIP_PROMO_CODE = 'LATINO5VIP' as const

export const STAFF_TEST_PROMO_COURSE_SLUG = 'bachata-lady-style' as const

const PRIVATE_BACHATA_PROMO_CODES = new Set<string>([
  STAFF_TEST_PROMO_CODE,
  LATINO5VIP_PROMO_CODE,
])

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
  return PRIVATE_BACHATA_PROMO_CODES.has(normalized) && slug === STAFF_TEST_PROMO_COURSE_SLUG
}