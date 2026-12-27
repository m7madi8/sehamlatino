import type { DisplayCurrency } from '@/lib/catalog-currency'
import { assertIntegerMinor } from '@/lib/money-minor'

/** ILS minor units (agorot): ₪500 */
export const HYP_INSTALLMENT_TIER_LOW_ILS_MINOR = 50_000

/** ILS minor units (agorot): ₪1200 */
export const HYP_INSTALLMENT_TIER_HIGH_ILS_MINOR = 120_000

export const HYP_INSTALLMENT_MAX_TASH = 3

/**
 * Maximum installment count (Tash) for Hyp APISign SIGN, from server-side charge amount.
 * Tiers apply only to ILS; other Hyp-supported currencies are single payment (Tash=1).
 */
export function resolveHypSignTash(amountMinor: number, currency: DisplayCurrency): number {
  if (currency !== 'ILS') return 1

  const minor = assertIntegerMinor(amountMinor, 'amountMinor')
  if (minor < HYP_INSTALLMENT_TIER_LOW_ILS_MINOR) return 1
  if (minor <= HYP_INSTALLMENT_TIER_HIGH_ILS_MINOR) return 2
  return HYP_INSTALLMENT_MAX_TASH
}