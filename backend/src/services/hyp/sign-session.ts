import { buildHypSignRequestParams } from '@/services/hyp/build-sign-request'
import { buildHostedPaymentUrl, requestPaymentPageSign, type HypFetchFn } from '@/services/hyp/client'
import { logHypPaymentEvent } from '@/services/hyp/logging'
import type { HypBuildSignInput, HypSignSessionResult } from '@/services/hyp/types'

/**
 * Create a hosted Hyp checkout URL (APISign SIGN). Does not persist orders — Phase 2 wiring.
 */
export async function createHypHostedSignSession(
  input: HypBuildSignInput,
  options?: { fetch?: HypFetchFn },
): Promise<HypSignSessionResult> {
  const { params, hypAmount, amountMinor, currency } = buildHypSignRequestParams(input)
  const signedQuery = await requestPaymentPageSign(params, options?.fetch)
  const redirectUrl = buildHostedPaymentUrl(signedQuery)

  logHypPaymentEvent('sign', {
    orderReference: input.orderReference,
    amountMinor,
    hypAmount,
    currency,
    paymentKind: input.paymentKind || 'full',
  })

  return {
    provider: 'hyp',
    orderReference: input.orderReference,
    redirectUrl,
    chargeAmountMinor: amountMinor,
    currency,
    hypAmount,
  }
}