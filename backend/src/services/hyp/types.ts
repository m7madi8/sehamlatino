import type { DisplayCurrency } from '@/lib/catalog-currency'

/** Result of classifying an APISign VERIFY HTTP response body. */
export type HypVerifyOutcome = 'paid' | 'retryable' | 'configuration_error' | 'needs_review'

export type HypVerifyResult = {
  verified: boolean
  outcome: HypVerifyOutcome
  ccode: string | null
  raw: string
  requestUrlForLog?: string
}

export type HypSignSessionResult = {
  provider: 'hyp'
  orderReference: string
  redirectUrl: string
  chargeAmountMinor: number
  currency: DisplayCurrency
  /** Major-unit amount string sent to Hyp (`Amount` parameter). */
  hypAmount: string
}

export type HypSignCustomer = {
  email?: string
  firstName?: string
  lastName?: string
  fullName?: string
  phone?: string
  city?: string
}

export type HypBuildSignInput = {
  orderReference: string
  currency: DisplayCurrency
  amountMinor: number
  customer?: HypSignCustomer
  description?: string
  paymentKind?: 'full' | 'deposit' | string
}

export type HypFetchResult = {
  ok: boolean
  status: number
  text: string
}

export type HypHostedPaymentMethods = {
  provider: 'hyp'
  hostedPage: true
  card: true
  applePay: true
  googlePay: true
  bit: true
  installments: boolean
}