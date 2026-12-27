import type { DisplayCurrency } from '@/lib/catalog-currency'

import { getHypPayConfig } from '@/services/hyp/config'
import { assertHypDisplayCurrency, currencyToHypCoin, minorToHypAmountString } from '@/services/hyp/currency'
import { resolveHypSignTash } from '@/services/hyp/installments'
import type { HypBuildSignInput, HypSignCustomer } from '@/services/hyp/types'

function splitName(fullName: string): { first: string; last: string } {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (!parts.length) return { first: '', last: '' }
  if (parts.length === 1) return { first: parts[0], last: '' }
  return { first: parts[0], last: parts.slice(1).join(' ') }
}

function resolveCustomerName(customer?: HypSignCustomer): { first: string; last: string } {
  if (!customer) return { first: '', last: '' }
  if (customer.fullName) return splitName(customer.fullName)
  return {
    first: String(customer.firstName || '').trim(),
    last: String(customer.lastName || '').trim(),
  }
}

/** Hyp bit expects Israeli mobile without country code (05xxxxxxxx). */
function formatHypCell(phone: string): string {
  let p = String(phone || '')
    .trim()
    .replace(/[\s\-().]/g, '')
  if (p.startsWith('+972')) p = `0${p.slice(4)}`
  else if (p.startsWith('972')) p = `0${p.slice(3)}`
  return p
}

export type BuiltSignRequest = {
  params: URLSearchParams
  hypAmount: string
  amountMinor: number
  currency: DisplayCurrency
  paymentKind: string
}

/**
 * Build APISign SIGN query for a hosted payment page.
 * Success / cancel redirect URLs are **not** in this SIGN payload — Hyp uses terminal
 * settings in the merchant portal (must match `HYP_RETURN_URL` / `resolveHypReturnUrl()`).
 * @see https://developers.hyp.co.il/pay/getting-started/creating-a-payment-page
 */
export function buildHypSignRequestParams(input: HypBuildSignInput): BuiltSignRequest {
  const cfg = getHypPayConfig()
  const currency = assertHypDisplayCurrency(input.currency)
  const amountMinor = input.amountMinor
  const hypAmount = minorToHypAmountString(amountMinor)
  const customer = input.customer
  const { first, last } = resolveCustomerName(customer)
  const paymentKind = input.paymentKind || 'full'

  const params = new URLSearchParams()
  params.set('action', 'APISign')
  params.set('What', 'SIGN')
  params.set('Sign', 'True')
  params.set('KEY', cfg.apiKey)
  params.set('PassP', cfg.apiPassp)
  params.set('Masof', cfg.masof)
  params.set('Amount', hypAmount)
  params.set('Coin', currencyToHypCoin(currency))
  params.set('Order', input.orderReference)
  params.set('PageLang', cfg.pageLang || 'HEB')

  if (cfg.pageTemplate) params.set('tmp', cfg.pageTemplate)
  if (first) params.set('ClientName', first)
  if (last) params.set('ClientLName', last)
  if (customer?.email) params.set('email', customer.email)
  if (customer?.phone) params.set('cell', formatHypCell(customer.phone))
  if (customer?.city) params.set('city', customer.city)

  const infoParts = [input.description || 'Seham Latino', paymentKind === 'deposit' ? '(deposit)' : ''].filter(
    Boolean,
  )
  if (infoParts.length) params.set('Info', infoParts.join(' '))

  params.set('Fild1', input.orderReference)
  if (customer?.email) params.set('Fild2', customer.email)
  params.set('Fild3', paymentKind)

  const tash = resolveHypSignTash(amountMinor, currency)
  params.set('Tash', String(tash))
  params.set('FixTash', 'False')
  params.set('tashType', '1')

  params.set('hideBtns', 'False')

  return { params, hypAmount, amountMinor, currency, paymentKind }
}