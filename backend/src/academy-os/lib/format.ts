import type { DisplayCurrency } from '@/lib/catalog-currency'

export function formatMinorAmount(minor: number, currency: DisplayCurrency, locale: string): string {
  const major = minor / 100
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
  }).format(major)
}

export function formatDateTime(iso: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}