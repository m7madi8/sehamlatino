import type { PoolClient } from 'pg'

import {
  isGlobalPaidServicesPromoRow,
  isLatino5VipPromoCode,
  promoAllowsRepeatRedemptionsPerStudent,
} from '@/lib/latino5vip-promo'
import { isStaffTestPrivatePromoCheckout } from '@/lib/staff-test-promo'
import { normalizePromoCode } from '@/lib/promo-code'
import { assertPromoDiscountShape } from '@/lib/promo-discount'
import { assertPromoCodesAcceptingCheckout, promoCodesGloballyDisabled } from '@/lib/promo-system-guard'
import { CommerceError } from '@/services/commerce-errors'

export async function lockPromoByCode(client: PoolClient, code: string): Promise<PromoRowEligibility | null> {
  const res = await client.query<PromoRowEligibility>(
    `SELECT id, code, course_slug, discount_kind, percent_off,
            fixed_final_price_minor, fixed_final_currency, enabled,
            max_redemptions_per_student, max_total_redemptions, repeatable_per_student
     FROM promo_codes
     WHERE code = $1
     LIMIT 1
     FOR UPDATE`,
    [code],
  )
  return res.rows[0] ?? null
}

export type PromoRowEligibility = {
  id: number
  code: string
  course_slug: string
  discount_kind?: string | null
  percent_off: string | number | null
  fixed_final_price_minor?: string | number | null
  fixed_final_currency?: string | null
  enabled: boolean
  max_redemptions_per_student: string | number
  max_total_redemptions: string | number | null
  repeatable_per_student?: boolean | null
}

function asInt(value: string | number | null | undefined): number | null {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

export function rejectPromoOnGiftCheckout(promoCode: string | undefined | null): void {
  const code = normalizePromoCode(String(promoCode ?? ''))
  if (!code) return
  if (promoCodesGloballyDisabled()) {
    assertPromoCodesAcceptingCheckout()
  }
  throw new CommerceError('Promo codes do not apply to gift purchases.', 'promo_gift_excluded', 403)
}

export function assertPromoUsableForPaidService(
  promo: PromoRowEligibility,
  serviceCourseSlug: string,
): void {
  if (!promo.enabled) {
    throw new CommerceError('This promo code is disabled.', 'promo_disabled', 403)
  }
  if (isGlobalPaidServicesPromoRow(promo)) {
    assertPromoDiscountShape(promo)
    return
  }
  if (promo.course_slug !== serviceCourseSlug) {
    throw new CommerceError('This promo code does not apply to this course.', 'promo_course_mismatch', 403)
  }
  const kind = assertPromoDiscountShape(promo)
  if (kind === 'percent_off') {
    const percent = asInt(promo.percent_off)
    if (percent !== 100) {
      throw new CommerceError('This promo code is not supported.', 'promo_unsupported', 400)
    }
  }
}

export function assertCourseVisibleForPromoCheckout(
  course: { status: string; visibility: string },
  promoCode: string,
  courseSlug: string,
): void {
  if (course.status !== 'published') {
    throw new CommerceError('Course is not available for purchase.', 'course_not_purchasable', 403)
  }
  const normalized = normalizePromoCode(promoCode)
  if (isLatino5VipPromoCode(normalized)) {
    return
  }
  if (course.visibility !== 'public' && !isStaffTestPrivatePromoCheckout(normalized, courseSlug)) {
    throw new CommerceError('Course is not available for purchase.', 'course_not_purchasable', 403)
  }
}

export async function assertPromoQuota(
  client: PoolClient,
  promo: PromoRowEligibility,
  studentId: number,
): Promise<void> {
  if (promoAllowsRepeatRedemptionsPerStudent(promo)) {
    const cap = asInt(promo.max_total_redemptions)
    if (cap == null) return
    const usedTotal = await client.query<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM promo_redemptions WHERE promo_id = $1`,
      [promo.id],
    )
    if (Number(usedTotal.rows[0]?.n ?? 0) >= cap) {
      throw new CommerceError('This promo code has reached its usage limit.', 'promo_exhausted', 403)
    }
    return
  }

  const perStudent = asInt(promo.max_redemptions_per_student) ?? 1
  const usedByStudent = await client.query<{ n: string }>(
    `SELECT COUNT(*)::text AS n FROM promo_redemptions WHERE promo_id = $1 AND student_id = $2`,
    [promo.id, studentId],
  )
  if (Number(usedByStudent.rows[0]?.n ?? 0) >= perStudent) {
    throw new CommerceError('You have already used this promo code.', 'promo_already_used', 409)
  }

  const cap = asInt(promo.max_total_redemptions)
  if (cap != null) {
    const usedTotal = await client.query<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM promo_redemptions WHERE promo_id = $1`,
      [promo.id],
    )
    if (Number(usedTotal.rows[0]?.n ?? 0) >= cap) {
      throw new CommerceError('This promo code has reached its usage limit.', 'promo_exhausted', 403)
    }
  }
}

export async function insertPromoRedemption(
  client: PoolClient,
  promo: PromoRowEligibility,
  studentId: number | null,
  orderId: number,
): Promise<void> {
  const enforceStudentOnce = !promoAllowsRepeatRedemptionsPerStudent(promo)
  await client.query(
    `INSERT INTO promo_redemptions (
      promo_id, student_id, order_id, enforce_student_once, updated_at, created_at
    ) VALUES ($1, $2, $3, $4, now(), now())`,
    [promo.id, studentId, orderId, enforceStudentOnce],
  )
}