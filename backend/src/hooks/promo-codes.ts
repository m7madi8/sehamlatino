import type { CollectionBeforeChangeHook } from 'payload'

import { promoDiscountKind } from '@/lib/promo-discount'

const LOCKED_FIELDS = [
  'code',
  'courseSlug',
  'discountKind',
  'percentOff',
  'fixedFinalCurrency',
  'maxRedemptionsPerStudent',
  'maxTotalRedemptions',
  'repeatablePerStudent',
  'notes',
] as const

/** Staff may toggle `enabled` and adjust `fixedFinalPriceMinor` on fixed-final promos. */
export const protectPromoCodeIntegrity: CollectionBeforeChangeHook = ({
  data,
  originalDoc,
  operation,
}) => {
  if (!data) return data
  if (operation === 'create') return data
  if (!originalDoc) return data

  const kind = promoDiscountKind({
    discount_kind: (data.discountKind ?? originalDoc.discountKind) as string,
  })

  for (const key of LOCKED_FIELDS) {
    if (
      key in data &&
      (data as Record<string, unknown>)[key] !== (originalDoc as Record<string, unknown>)[key]
    ) {
      throw new Error(`Promo field ${key} cannot be changed from Academy OS.`)
    }
  }

  if (
    kind === 'fixed_final_price' &&
    'fixedFinalPriceMinor' in data &&
    (data as Record<string, unknown>).fixedFinalPriceMinor !==
      (originalDoc as Record<string, unknown>).fixedFinalPriceMinor
  ) {
    const next = (data as Record<string, unknown>).fixedFinalPriceMinor
    if (typeof next !== 'number' || !Number.isInteger(next) || next < 1) {
      throw new Error('fixedFinalPriceMinor must be a positive integer (minor units).')
    }
    return data
  }

  if (
    'fixedFinalPriceMinor' in data &&
    (data as Record<string, unknown>).fixedFinalPriceMinor !==
      (originalDoc as Record<string, unknown>).fixedFinalPriceMinor
  ) {
    throw new Error('Promo field fixedFinalPriceMinor cannot be changed for this discount kind.')
  }

  return data
}