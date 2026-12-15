import type { CollectionBeforeChangeHook } from 'payload'

const SYSTEM_ONLY_FIELDS = [
  'invoiceNumber',
  'order',
  'accessToken',
  'customerEmail',
  'customerName',
  'amountMinor',
  'currency',
  'issuedAt',
] as const

/** Invoices are issued only after verified settlement — not manual OS edits. */
export const protectCommerceInvoiceIntegrity: CollectionBeforeChangeHook = ({
  data,
  originalDoc,
  operation,
  req,
}) => {
  if (!data) return data
  if (req?.context?.commerceSystem === true) return data

  if (operation === 'create') {
    throw new Error('Invoices can only be created through commerce settlement workflows.')
  }

  if (!originalDoc) return data

  for (const key of SYSTEM_ONLY_FIELDS) {
    if (
      key in data &&
      (data as Record<string, unknown>)[key] !== (originalDoc as Record<string, unknown>)[key]
    ) {
      throw new Error(`Invoice field ${key} cannot be changed manually.`)
    }
  }

  return data
}