import type { DisplayCurrency } from '@/lib/catalog-currency'

/**
 * Wrapped in a left-to-right isolate (LRI…PDI): inside RTL text the bidi algorithm
 * would otherwise split symbols like "US$" and render "$US 110.00".
 */
export function formatMinorAmount(minor: number, currency: DisplayCurrency, locale: string): string {
  const major = minor / 100
  const formatted = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
  }).format(major)
  return `\u2066${formatted.replace(/[\u200e\u200f]/g, '')}\u2069`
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

export function formatDate(iso: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(iso))
  } catch {
    return iso
  }
}

export function formatNumber(value: number, locale: string): string {
  return new Intl.NumberFormat(locale).format(value)
}
