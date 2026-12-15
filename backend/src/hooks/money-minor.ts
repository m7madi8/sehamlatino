import type { CollectionBeforeChangeHook } from 'payload'

import { assertIntegerMinor } from '@/lib/money-minor'

/** Reject non-integer `amountMinor` on payment / refund style collections. */
export const assertAmountMinorInteger: CollectionBeforeChangeHook = ({ data }) => {
  if (!data || data.amountMinor === undefined || data.amountMinor === null) return data
  assertIntegerMinor(data.amountMinor, 'amountMinor')
  return data
}

/** Reject non-integer pricing[].amountMinor on gift products. */
export const assertGiftPricingMinorInteger: CollectionBeforeChangeHook = ({ data }) => {
  if (!data) return data
  const pricing = Array.isArray(data.pricing) ? data.pricing : []
  for (const [index, row] of pricing.entries()) {
    const amount = (row as { amountMinor?: unknown }).amountMinor
    if (amount === undefined || amount === null) continue
    assertIntegerMinor(amount, `pricing[${index}].amountMinor`)
  }
  return data
}
