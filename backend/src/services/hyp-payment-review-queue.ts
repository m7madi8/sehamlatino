import type { Payload } from 'payload'

import type { DisplayCurrency } from '@/lib/catalog-currency'
import { PAYMENTS_COLLECTION, REGISTRATION_REQUESTS_COLLECTION } from '@/lib/constants'

export type HypPaymentReviewItem = {
  paymentId: number
  orderReference: string
  requestReference: string | null
  productType: string | null
  amountMinor: number
  currency: DisplayCurrency
  verificationStatus: string
  paymentStatus: string
  orderPaymentStatus: string
  providerTransactionReference: string | null
  ageHours: number
  /** Read-only hint for staff — never auto-settles. */
  reviewReason: 'stale_unverified_attempt' | 'processing_without_verify' | 'txn_stored_unsettled'
}

function ageHours(iso: string): number {
  const t = new Date(iso).getTime()
  if (!Number.isFinite(t)) return 0
  return Math.round((Date.now() - t) / 3600_000)
}

/**
 * Hyp attempts that may need staff review. Does not mutate payment or order state.
 */
export async function listHypPaymentsRequiringStaffReview(
  payload: Payload,
  options?: { staleAfterHours?: number; limit?: number },
): Promise<HypPaymentReviewItem[]> {
  const staleAfterHours = options?.staleAfterHours ?? 2
  const limit = options?.limit ?? 50

  const payments = await payload.find({
    collection: PAYMENTS_COLLECTION,
    where: {
      and: [
        { provider: { equals: 'hyp' } },
        { status: { not_equals: 'cancelled' } },
        {
          or: [
            {
              and: [
                { verificationStatus: { equals: 'unverified' } },
                { status: { equals: 'initiated' } },
              ],
            },
            { verificationStatus: { equals: 'failed' } },
          ],
        },
      ],
    },
    sort: 'createdAt',
    limit: 200,
    depth: 1,
    overrideAccess: true,
  })

  const out: HypPaymentReviewItem[] = []

  for (const p of payments.docs) {
    const order = typeof p.order === 'object' ? p.order : null
    if (!order?.orderReference) continue
    if (order.paymentStatus === 'paid') continue

    const hours = ageHours(p.createdAt)
    let reviewReason: HypPaymentReviewItem['reviewReason'] | null = null

    if (p.providerTransactionReference && p.verificationStatus === 'unverified') {
      reviewReason = 'txn_stored_unsettled'
    } else if (order.paymentStatus === 'processing') {
      reviewReason = 'processing_without_verify'
    } else if (hours >= staleAfterHours && p.verificationStatus === 'unverified') {
      reviewReason = 'stale_unverified_attempt'
    }

    if (!reviewReason) continue

    const firstItem = order.items?.[0]
    let requestReference: string | null = null
    if (order.registrationRequest != null) {
      const regId =
        typeof order.registrationRequest === 'object'
          ? order.registrationRequest.id
          : order.registrationRequest
      try {
        const reg = await payload.findByID({
          collection: REGISTRATION_REQUESTS_COLLECTION,
          id: regId,
          depth: 0,
          overrideAccess: true,
        })
        requestReference = reg?.requestReference ?? null
      } catch {
        requestReference = null
      }
    }

    out.push({
      paymentId: p.id,
      orderReference: order.orderReference,
      requestReference,
      productType: firstItem?.productType ?? null,
      amountMinor: p.amountMinor ?? 0,
      currency: p.currency as DisplayCurrency,
      verificationStatus: p.verificationStatus,
      paymentStatus: p.status,
      orderPaymentStatus: order.paymentStatus ?? 'unpaid',
      providerTransactionReference: p.providerTransactionReference ?? null,
      ageHours: hours,
      reviewReason,
    })
    if (out.length >= limit) break
  }

  return out
}

export async function countHypPaymentsRequiringStaffReview(
  payload: Payload,
  staleAfterHours = 2,
): Promise<number> {
  const items = await listHypPaymentsRequiringStaffReview(payload, { staleAfterHours, limit: 500 })
  return items.length
}