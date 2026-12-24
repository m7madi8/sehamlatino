import type { DisplayCurrency } from '@/lib/catalog-currency'
import { isDisplayCurrency } from '@/lib/catalog-currency'
import { assertIntegerMinor } from '@/lib/money-minor'
import { CommerceError } from '@/services/commerce-errors'

export type PromoDiscountKind = 'percent_off' | 'fixed_final_price'

export type PromoRowDiscountFields = {
  discount_kind?: string | null
  percent_off?: string | number | null
  fixed_final_price_minor?: string | number | null
  fixed_final_currency?: string | null
}

export function promoDiscountKind(row: PromoRowDiscountFields): PromoDiscountKind {
  const raw = (row.discount_kind ?? 'percent_off').toString().trim().toLowerCase()
  if (raw === 'fixed_final_price') return 'fixed_final_price'
  return 'percent_off'
}

function asInt(value: string | number | null | undefined): number | null {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

/** Ensures percent_off and fixed_final_price are mutually exclusive and well-formed. */
export function assertPromoDiscountShape(row: PromoRowDiscountFields): PromoDiscountKind {
  const kind = promoDiscountKind(row)
  const hasPercent = row.percent_off != null && row.percent_off !== ''
  const hasFixed = row.fixed_final_price_minor != null && row.fixed_final_price_minor !== ''

  if (kind === 'percent_off') {
    if (hasFixed) {
      throw new CommerceError('Promo configuration is invalid.', 'promo_invalid_config', 500)
    }
    const percent = asInt(row.percent_off)
    if (percent == null || percent < 1 || percent > 100) {
      throw new CommerceError('This promo code is not supported.', 'promo_unsupported', 400)
    }
    return kind
  }

  if (hasPercent) {
    throw new CommerceError('Promo configuration is invalid.', 'promo_invalid_config', 500)
  }
  const total = assertIntegerMinor(row.fixed_final_price_minor, 'fixedFinalPriceMinor')
  if (total < 0) {
    throw new CommerceError('This promo code is not supported.', 'promo_unsupported', 400)
  }
  const currency = row.fixed_final_currency?.trim().toUpperCase()
  if (!currency || !isDisplayCurrency(currency)) {
    throw new CommerceError('This promo code is not supported.', 'promo_unsupported', 400)
  }
  if (total === 0) {
    throw new CommerceError('Use a 100% percent promo for free checkout.', 'promo_unsupported', 400)
  }
  return kind
}

export type ResolvedPromoAmounts = {
  discountKind: PromoDiscountKind
  discountMinor: number
  totalMinor: number
  discountPercent?: number
  fixedFinalPriceMinor?: number
  fixedFinalCurrency?: DisplayCurrency
}

/**
 * Authoritative promo math from DB row + catalog subtotal. Client amounts are ignored.
 */
export function resolvePromoCheckoutAmounts(
  row: PromoRowDiscountFields,
  currency: DisplayCurrency,
  subtotalMinor: number,
): ResolvedPromoAmounts {
  const kind = assertPromoDiscountShape(row)
  const subtotal = assertIntegerMinor(subtotalMinor, 'subtotalMinor')

  if (kind === 'percent_off') {
    const percent = asInt(row.percent_off) ?? 0
    if (percent === 100) {
      return {
        discountKind: kind,
        discountMinor: subtotal,
        totalMinor: 0,
        discountPercent: 100,
      }
    }
    if (percent < 1 || percent > 99) {
      throw new CommerceError('This promo code is not supported.', 'promo_unsupported', 400)
    }
    const discountMinor = Math.floor((subtotal * percent) / 100)
    const totalMinor = subtotal - discountMinor
    if (totalMinor <= 0) {
      throw new CommerceError(
        'This promo discount cannot be applied to this price.',
        'promo_unsupported',
        400,
      )
    }
    return {
      discountKind: kind,
      discountMinor,
      totalMinor,
      discountPercent: percent,
    }
  }

  const fixedCurrency = row.fixed_final_currency!.trim().toUpperCase() as DisplayCurrency
  if (fixedCurrency !== currency) {
    throw new CommerceError(
      'This promo code does not apply to this checkout currency.',
      'promo_currency_mismatch',
      400,
    )
  }
  const totalMinor = assertIntegerMinor(row.fixed_final_price_minor, 'fixedFinalPriceMinor')
  if (totalMinor >= subtotal) {
    throw new CommerceError('This promo code is not supported.', 'promo_unsupported', 400)
  }
  const discountMinor = subtotal - totalMinor
  return {
    discountKind: kind,
    discountMinor,
    totalMinor,
    fixedFinalPriceMinor: totalMinor,
    fixedFinalCurrency: fixedCurrency,
  }
}