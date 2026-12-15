import type { DisplayCurrency } from '@/lib/catalog-currency'

const ACADEMY_TZ = 'Asia/Jerusalem'

/** Strip bidi marks and isolate as LTR so RTL layout cannot reorder digits. */
function isolateLtr(value: string): string {
  const clean = value
    .replace(/[\u200e\u200f\u061c\u2066-\u2069]/g, '')
    .replace(/\u060c/g, ',')
  return `\u2066${clean}\u2069`
}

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
    numberingSystem: 'latn',
  }).format(major)
  return isolateLtr(formatted)
}

export function formatDateTime(iso: string, locale: string): string {
  try {
    return isolateLtr(
      new Intl.DateTimeFormat(locale, {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        hourCycle: 'h23',
        numberingSystem: 'latn',
        timeZone: ACADEMY_TZ,
      }).format(new Date(iso)),
    )
  } catch {
    return iso
  }
}

export function formatDate(iso: string, locale: string): string {
  try {
    return isolateLtr(
      new Intl.DateTimeFormat(locale, {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        numberingSystem: 'latn',
        timeZone: ACADEMY_TZ,
      }).format(new Date(iso)),
    )
  } catch {
    return iso
  }
}

export function formatNumber(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { numberingSystem: 'latn' }).format(value)
}
