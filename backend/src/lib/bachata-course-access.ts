import type { AccessDurationPolicy } from '@/lib/catalog-access-duration'

/** Flagship recorded course — fixed 12-calendar-month learning access per entitlement. */
export const BACHATA_LADY_STYLE_SLUG = 'bachata-lady-style' as const

export const BACHATA_LADY_STYLE_ACCESS_POLICY: AccessDurationPolicy = {
  kind: 'calendar_months',
  value: 12,
}

/**
 * At grant time, Bachata always receives exactly 12 calendar months.
 * Other courses keep their catalog `accessDuration` unchanged.
 */
export function resolveCourseAccessPolicyForGrant(
  courseSlug: string | null | undefined,
  catalogPolicy: AccessDurationPolicy,
): AccessDurationPolicy {
  if (courseSlug === BACHATA_LADY_STYLE_SLUG) {
    return { ...BACHATA_LADY_STYLE_ACCESS_POLICY }
  }
  return catalogPolicy
}

export function defaultCatalogAccessPolicy(
  courseSlug: string | null | undefined,
): AccessDurationPolicy {
  return resolveCourseAccessPolicyForGrant(courseSlug, {
    kind: 'calendar_months',
    value: 12,
  })
}