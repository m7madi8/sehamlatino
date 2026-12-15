import type { CollectionBeforeChangeHook } from 'payload'

const SYSTEM_ONLY_FIELDS = [
  'status',
  'verificationStatus',
  'verifiedAt',
  'providerTransactionReference',
  'providerSessionReference',
  'amountMinor',
  'currency',
  'order',
  'provider',
] as const

/** Payment rows change only through Hyp/settlement services — not manual staff edits. */
export const protectPaymentIntegrity: CollectionBeforeChangeHook = ({
  data,
  originalDoc,
  operation,
  req,
}) => {
  if (!data) return data
  if (operation === 'create') {
    if (req?.context?.commerceSystem !== true) {
      throw new Error('Payments can only be created through checkout and payment workflows.')
    }
    return data
  }

  if (!originalDoc) return data
  if (req?.context?.commerceSystem === true) return data

  for (const key of SYSTEM_ONLY_FIELDS) {
    if (
      key in data &&
      (data as Record<string, unknown>)[key] !== (originalDoc as Record<string, unknown>)[key]
    ) {
      throw new Error(
        `Payment field ${key} cannot be changed manually — status follows verified Hyp settlement only.`,
      )
    }
  }

  return data
}