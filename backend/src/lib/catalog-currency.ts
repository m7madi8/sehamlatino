export const DISPLAY_CURRENCIES = ['ILS', 'USD', 'EUR'] as const
export type DisplayCurrency = (typeof DISPLAY_CURRENCIES)[number]

export function isDisplayCurrency(value: string): value is DisplayCurrency {
  return (DISPLAY_CURRENCIES as readonly string[]).includes(value)
}

export type CoursePriceRow = {
  currency: DisplayCurrency
  amountMinor: number
  enabled: boolean
  acceptedForPayment: boolean
}

export function validateCoursePricing(rows: CoursePriceRow[]): string | null {
  if (!rows?.length) return 'At least one price row is required.'
  const seen = new Set<string>()
  for (const row of rows) {
    if (!isDisplayCurrency(row.currency)) return `Invalid currency: ${row.currency}`
    if (seen.has(row.currency)) return `Duplicate currency: ${row.currency}`
    seen.add(row.currency)
    if (
      typeof row.amountMinor !== 'number' ||
      !Number.isFinite(row.amountMinor) ||
      !Number.isInteger(row.amountMinor) ||
      row.amountMinor < 0 ||
      !Number.isSafeInteger(row.amountMinor)
    ) {
      return `${row.currency}: amountMinor must be a non-negative integer minor-unit amount.`
    }
  }
  return null
}

export function serializePublicPrice(row: CoursePriceRow): {
  currency: DisplayCurrency
  amountMinor: number
  displayAmount: string
  acceptedForPayment: boolean
} {
  const symbols: Record<DisplayCurrency, string> = { ILS: '₪', USD: '$', EUR: '€' }
  const major = row.amountMinor / 100
  const display =
    row.currency === 'ILS'
      ? `${symbols.ILS}${major}`
      : row.currency === 'USD'
        ? `$${major}`
        : `€${major}`
  return {
    currency: row.currency,
    amountMinor: row.amountMinor,
    displayAmount: display,
    acceptedForPayment: row.acceptedForPayment,
  }
}