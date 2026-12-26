import { normalizePromoCode } from '@/lib/promo-code'

export const LATINO5VIP_PROMO_CODE = 'LATINO5VIP' as const

/** Sentinel course_slug — promo applies to all eligible paid offerings (services, courses, gifts). */
export const GLOBAL_PROMO_COURSE_SLUG = '*' as const

export const LATINO5VIP_PERCENT_OFF = 99 as const

export function isLatino5VipPromoCode(promoCode: string): boolean {
  return normalizePromoCode(promoCode) === LATINO5VIP_PROMO_CODE
}

export function isGlobalPaidServicesPromoRow(row: {
  code?: string | null
  course_slug?: string | null
}): boolean {
  if (isLatino5VipPromoCode(String(row.code ?? ''))) return true
  return String(row.course_slug ?? '').trim() === GLOBAL_PROMO_COURSE_SLUG
}

export function promoAllowsRepeatRedemptionsPerStudent(row: {
  code?: string | null
  repeatable_per_student?: boolean | null
  max_redemptions_per_student?: string | number | null
}): boolean {
  if (row.repeatable_per_student === true) return true
  if (isLatino5VipPromoCode(String(row.code ?? ''))) return true
  const cap = Number(row.max_redemptions_per_student ?? 1)
  return Number.isFinite(cap) && cap > 1_000_000
}