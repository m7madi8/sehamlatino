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

export function canApplyVerifiedSettlement(input: {
  orderPaymentStatus: string
  paymentStatus: string
  paymentVerificationStatus: string
}): boolean {
  if (isSettlementComplete(input)) return false
  if (input.paymentVerificationStatus === 'verified') return false
  if (input.paymentStatus === 'succeeded') return false
  if (input.paymentStatus === 'failed' || input.paymentStatus === 'cancelled') return false
  if (input.orderPaymentStatus === 'paid') return false
  if (input.orderPaymentStatus === 'refunded' || input.orderPaymentStatus === 'partially_refunded') {
    return false
  }
  return isSettlablePaymentAttempt({
    status: input.paymentStatus,
    verificationStatus: input.paymentVerificationStatus,
  })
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