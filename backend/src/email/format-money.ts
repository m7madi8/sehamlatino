import type { DisplayCurrency } from '@/lib/catalog-currency'

export function formatMinorForEmail(amountMinor: number, currency: DisplayCurrency): string {
  const major = amountMinor / 100
  const formatted =
    currency === 'ILS'
      ? `₪${formatMajor(major)}`
      : currency === 'USD'
        ? `$${formatMajor(major)}`
        : `€${formatMajor(major)}`
  return formatted
}

function formatMajor(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, '')
}