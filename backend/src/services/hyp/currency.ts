import { DISPLAY_CURRENCIES, isDisplayCurrency, type DisplayCurrency } from '@/lib/catalog-currency'
import { assertIntegerMinor } from '@/lib/money-minor'

import { HypError } from '@/services/hyp/errors'

/** Hyp Pay `Coin` values — @see https://developers.hyp.co.il/pay/reference/actions */
const COIN_BY_CURRENCY: Record<DisplayCurrency, string> = {
  ILS: '1',
  USD: '2',
  EUR: '3',
}

const COIN_TO_CURRENCY: Record<string, DisplayCurrency> = {
  '1': 'ILS',
  '2': 'USD',
  '3': 'EUR',
}

/** GBP is supported by Hyp but not sold on Seham catalog — documented for completeness. */
const COIN_GBP = '4'

export function assertHypDisplayCurrency(currency: string): DisplayCurrency {
  const code = String(currency || '').trim().toUpperCase()
  if (!isDisplayCurrency(code)) {
    throw new HypError(
      `Currency ${code || '(empty)'} is not enabled for Hyp checkout (${DISPLAY_CURRENCIES.join(', ')}).`,
      'HYP_UNSUPPORTED_CURRENCY',
    )
  }
  return code
}

export function currencyToHypCoin(currency: DisplayCurrency): string {
  return COIN_BY_CURRENCY[currency]
}

export function hypCoinToDisplayCurrency(coin: string): DisplayCurrency | null {
  const key = String(coin || '').trim()
  return COIN_TO_CURRENCY[key] ?? null
}

/**
 * Convert Seham integer minor units to Hyp `Amount` (major units, up to 2 decimal places).
 * Uses integer arithmetic to avoid float drift.
 */
export function minorToHypAmountString(amountMinor: number): string {
  const minor = assertIntegerMinor(amountMinor, 'amountMinor')
  if (minor <= 0) {
    throw new HypError('Payment amount must be greater than zero', 'HYP_INVALID_AMOUNT')
  }
  const majorInteger = Math.floor(minor / 100)
  const remainder = minor % 100
  if (remainder === 0) {
    return String(majorInteger)
  }
  const frac = String(remainder).padStart(2, '0').replace(/0+$/, '')
  return `${majorInteger}.${frac}`
}

/** Compare Hyp redirect/sign amount (major string) to Seham minor units. */
export function hypAmountMatchesMinor(hypAmount: string | number, amountMinor: number): boolean {
  const minor = assertIntegerMinor(amountMinor, 'amountMinor')
  const receivedMinor = hypMajorToMinor(hypAmount)
  return receivedMinor === minor
}

export function hypMajorToMinor(hypAmount: string | number): number {
  const raw = String(hypAmount ?? '').trim()
  if (!raw || !/^-?\d+(\.\d{1,2})?$/.test(raw)) {
    throw new HypError('Invalid Hyp amount format', 'HYP_INVALID_AMOUNT')
  }
  const negative = raw.startsWith('-')
  const normalized = negative ? raw.slice(1) : raw
  const [wholePart, fracPart = ''] = normalized.split('.')
  const whole = Number(wholePart)
  if (!Number.isFinite(whole)) {
    throw new HypError('Invalid Hyp amount format', 'HYP_INVALID_AMOUNT')
  }
  const fracPadded = fracPart.padEnd(2, '0').slice(0, 2)
  const frac = fracPadded ? Number(fracPadded) : 0
  if (!Number.isFinite(frac)) {
    throw new HypError('Invalid Hyp amount format', 'HYP_INVALID_AMOUNT')
  }
  const minor = whole * 100 + frac
  if (negative) return -minor
  return minor
}

export function isHypCoinSupportedForSeham(coin: string): boolean {
  return hypCoinToDisplayCurrency(coin) !== null
}

/**
 * Map Hyp success-redirect currency fields to Seham display currency.
 * Hyp may send ISO codes (`ILS`) or coin ids (`1`) on `Currency` / `Coin` (not only on `Coin`).
 */
export function resolveHypRedirectDisplayCurrency(
  redirectParams: Record<string, string>,
): DisplayCurrency | null {
  const tryRaw = (raw: string | undefined): DisplayCurrency | null => {
    if (raw == null || String(raw).trim() === '') return null
    const trimmed = String(raw).trim()
    const upper = trimmed.toUpperCase()
    if (isDisplayCurrency(upper)) return upper
    return hypCoinToDisplayCurrency(trimmed)
  }

  const fromExplicit =
    tryRaw(redirectParams.Currency) ?? tryRaw(redirectParams.currency) ?? tryRaw(redirectParams.CUR)
  if (fromExplicit) return fromExplicit

  return tryRaw(redirectParams.Coin)
}

export { COIN_GBP }