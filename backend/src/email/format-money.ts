import type { DisplayCurrency } from '@/lib/catalog-currency'

export function formatMinorForEmail(
  amountMinor: number,
  currency: DisplayCurrency,
  locale: 'ar' | 'en' = 'ar',
): string {
  const major = amountMinor / 100
  const majorStr = formatMajor(major)
  if (locale === 'en') {
    if (currency === 'ILS') return `ILS ${majorStr}`
    if (currency === 'USD') return `USD ${majorStr}`
    return `EUR ${majorStr}`
  }
  if (currency === 'ILS') return `₪${majorStr}`
  if (currency === 'USD') return `$${majorStr}`
  return `€${majorStr}`
}

function formatMajor(value: number): string {
  return value.toFixed(2)
}