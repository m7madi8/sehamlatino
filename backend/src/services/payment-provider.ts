import { getEnv } from '@/lib/env'
import { isHypPayOperational } from '@/services/hyp'
import { createHypPaymentProviderAdapter } from '@/services/payment-provider-hyp'
import type { HypFetchFn } from '@/services/hyp'
import { CommerceError } from '@/services/commerce-errors'

export type PaymentProviderId = 'unconfigured' | 'stripe' | 'paypal' | 'hyp' | 'tranzila' | 'cardcom'

export type HostedCheckoutIntent = {
  provider: PaymentProviderId
  sessionReference: string
  redirectUrl: string
  expiresAt: string
}

export interface PaymentProviderAdapter {
  id: PaymentProviderId
  createHostedCheckoutSession(args: {
    orderReference: string
    currency: string
    amountMinor: number
    customerEmail: string
    customerFirstName?: string
    customerLastName?: string
    expiresAt: string
  }): Promise<HostedCheckoutIntent>
  verifyProviderEvent(_raw: unknown): Promise<{ verified: boolean }>
}

export function getConfiguredPaymentProvider(): PaymentProviderId {
  const env = getEnv()
  const id = env.PAYMENT_PROVIDER?.toLowerCase()
  if (id === 'hyp') {
    return isHypPayOperational() ? 'hyp' : 'unconfigured'
  }
  if (!id || !env.PAYMENT_API_KEY) return 'unconfigured'
  if (id === 'stripe' || id === 'paypal' || id === 'tranzila' || id === 'cardcom') {
    return id
  }
  return 'unconfigured'
}

export function assertPaymentProviderAvailable(): PaymentProviderId {
  const provider = getConfiguredPaymentProvider()
  if (provider === 'unconfigured') {
    throw new CommerceError(
      'Payment processing is not available yet.',
      'payment_provider_unavailable',
      503,
    )
  }
  return provider
}

export function getPaymentProviderAdapter(options?: {
  hypFetch?: HypFetchFn
}): PaymentProviderAdapter | null {
  const provider = getConfiguredPaymentProvider()
  if (provider === 'hyp') {
    return createHypPaymentProviderAdapter(options?.hypFetch)
  }
  if (provider === 'unconfigured') return null
  return null
}