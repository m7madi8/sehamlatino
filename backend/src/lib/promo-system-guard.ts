import { CommerceError } from '@/services/commerce-errors'

/**
 * Temporary operations flag — flip to `false` to re-enable promo codes (no DB migration).
 * Central kill-switch for all visitor checkout and registration promo paths.
 */
export const PROMO_CODES_GLOBALLY_DISABLED = false

export const PROMO_SYSTEM_DISABLED_CODE = 'promo_system_disabled'

const MSG_EN = 'Promo codes are temporarily unavailable.'
const MSG_AR = 'أكواد الخصم غير متاحة مؤقتاً.'

export function promoCodesGloballyDisabled(): boolean {
  return PROMO_CODES_GLOBALLY_DISABLED
}

export function promoSystemDisabledMessage(locale: 'ar' | 'en' = 'ar'): string {
  return locale === 'en' ? MSG_EN : MSG_AR
}

export function assertPromoCodesAcceptingCheckout(): void {
  if (!promoCodesGloballyDisabled()) return
  throw new CommerceError(MSG_EN, PROMO_SYSTEM_DISABLED_CODE, 403)
}

export function assertPromoCodesAcceptingRegistration(locale: 'ar' | 'en' = 'ar'): void {
  if (!promoCodesGloballyDisabled()) return
  throw new CommerceError(promoSystemDisabledMessage(locale), PROMO_SYSTEM_DISABLED_CODE, 403)
}

export function rejectPromoCodeInputIfDisabled(
  raw: string | undefined | null,
  locale: 'ar' | 'en' = 'ar',
): void {
  const code = String(raw ?? '').trim()
  if (!code) return
  assertPromoCodesAcceptingRegistration(locale)
}