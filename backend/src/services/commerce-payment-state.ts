/**
 * Commerce payment settlement state rules (Phase 2A hardening).
 * Fulfillment must require both order paid and payment verified — see isSettlementComplete().
 */

export type OrderPaymentStatus =
  | 'unpaid'
  | 'processing'
  | 'paid'
  | 'failed'
  | 'refunded'
  | 'partially_refunded'

export type PaymentRecordStatus = 'initiated' | 'succeeded' | 'failed' | 'cancelled'
export type PaymentVerificationStatus = 'unverified' | 'verified' | 'merchant_verified' | 'failed'

export function isPaymentProofSettled(verificationStatus: string): boolean {
  return verificationStatus === 'verified' || verificationStatus === 'merchant_verified'
}

export function isSettlementComplete(input: {
  orderPaymentStatus: string
  paymentVerificationStatus: string
}): boolean {
  return input.orderPaymentStatus === 'paid' && isPaymentProofSettled(input.paymentVerificationStatus)
}

export function isApisignVerifiedSettlement(paymentVerificationStatus: string): boolean {
  return paymentVerificationStatus === 'verified'
}

/** Settlable Hyp attempt: open initiated checkout, bound to order reference session. */
export function isSettlablePaymentAttempt(input: {
  status: string
  verificationStatus: string
}): boolean {
  return input.status === 'initiated' && input.verificationStatus === 'unverified'
}

export function canRecoverErroneousDeclineSettlement(input: {
  orderPaymentStatus: string
  paymentStatus: string
  paymentVerificationStatus: string
  providerSessionReference: string | null
  providerTransactionReference: string | null
  orderReference: string
  hypTransactionId: string
}): boolean {
  if (input.orderPaymentStatus === 'paid') return false
  if (
    input.orderPaymentStatus === 'refunded' ||
    input.orderPaymentStatus === 'partially_refunded'
  ) {
    return false
  }
  if (input.paymentStatus !== 'failed' || input.paymentVerificationStatus !== 'failed') {
    return false
  }
  if (input.providerSessionReference !== input.orderReference) return false
  if (input.providerTransactionReference !== input.hypTransactionId) return false
  return input.orderPaymentStatus === 'failed' || input.orderPaymentStatus === 'processing'
}

/** OPEN initiated attempt or recovery after false decline with txn already stored on payment. */
export function canApplyHypPaymentSettlement(input: {
  orderPaymentStatus: string
  paymentStatus: string
  paymentVerificationStatus: string
  providerSessionReference: string | null
  providerTransactionReference: string | null
  orderReference: string
  hypTransactionId: string
}): boolean {
  if (isSettlementComplete(input)) return false
  if (isPaymentProofSettled(input.paymentVerificationStatus)) return false
  if (input.paymentStatus === 'succeeded') return false
  if (input.paymentStatus === 'cancelled') return false
  if (input.orderPaymentStatus === 'paid') return false
  if (
    input.orderPaymentStatus === 'refunded' ||
    input.orderPaymentStatus === 'partially_refunded'
  ) {
    return false
  }
  if (
    isSettlablePaymentAttempt({
      status: input.paymentStatus,
      verificationStatus: input.paymentVerificationStatus,
    })
  ) {
    return true
  }
  return canRecoverErroneousDeclineSettlement(input)
}


export function orderExpired(expiresAt: Date | string | null | undefined, now = new Date()): boolean {
  if (!expiresAt) return false
  const t = expiresAt instanceof Date ? expiresAt.getTime() : new Date(expiresAt).getTime()
  return Number.isFinite(t) && t < now.getTime()
}

/**
 * Order + payment during VERIFY uncertainty — documented pairing (M4).
 * Order: processing (checkout awaiting gateway proof).
 * Payment: initiated / unverified (no succeeded without verified).
 */
export const PROCESSING_PAIR = {
  orderPaymentStatus: 'processing' as const,
  paymentStatus: 'initiated' as const,
  paymentVerificationStatus: 'unverified' as const,
}