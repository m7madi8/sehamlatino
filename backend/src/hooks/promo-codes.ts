import type { CollectionBeforeChangeHook } from 'payload'

const LOCKED_FIELDS = [
  'code',
  'courseSlug',
  'percentOff',
  'maxRedemptionsPerStudent',
  'maxTotalRedemptions',
  'notes',
] as const

/** Staff may only toggle `enabled`. Code rules stay seed/system-owned. */
export const protectPromoCodeIntegrity: CollectionBeforeChangeHook = ({
  data,
  originalDoc,
  operation,
}) => {
  if (!data) return data
  if (operation === 'create') return data
  if (!originalDoc) return data

  for (const key of LOCKED_FIELDS) {
    if (
      key in data &&
      (data as Record<string, unknown>)[key] !== (originalDoc as Record<string, unknown>)[key]
    ) {
      throw new Error(`Promo field ${key} cannot be changed from Academy OS.`)
    }
  }

  return data
}
