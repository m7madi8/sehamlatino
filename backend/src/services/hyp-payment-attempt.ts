import type { Payload } from 'payload'

import { PAYMENTS_COLLECTION } from '@/lib/constants'
import type { Payment } from '@/payload-types'

/**
 * Hyp checkout attempt eligible for VERIFY settlement:
 * open initiated row, or erroneous decline with the same gateway txn id stored on payment.
 */
export async function findHypPaymentAttemptForSettlement(
  payload: Payload,
  orderId: number,
  orderReference: string,
  hypTransactionId?: string | null,
): Promise<Payment | null> {
  const open = await payload.find({
    collection: PAYMENTS_COLLECTION,
    where: {
      and: [
        { order: { equals: orderId } },
        { providerSessionReference: { equals: orderReference } },
        { status: { equals: 'initiated' } },
        { verificationStatus: { equals: 'unverified' } },
      ],
    },
    sort: '-createdAt',
    limit: 1,
    overrideAccess: true,
  })
  if (open.docs[0]) return open.docs[0]

  const txn = String(hypTransactionId || '').trim()
  if (!txn) return null

  const recoverable = await payload.find({
    collection: PAYMENTS_COLLECTION,
    where: {
      and: [
        { order: { equals: orderId } },
        { providerSessionReference: { equals: orderReference } },
        { status: { equals: 'failed' } },
        { verificationStatus: { equals: 'failed' } },
        { providerTransactionReference: { equals: txn } },
      ],
    },
    sort: '-createdAt',
    limit: 1,
    overrideAccess: true,
  })
  return recoverable.docs[0] ?? null
}

/** Block a second hosted SIGN while a gateway txn is stored but not cryptographically settled. */
export async function assertNoUnsettledHypTransactionOnOrder(
  payload: Payload,
  orderId: number,
): Promise<void> {
  const rows = await payload.find({
    collection: PAYMENTS_COLLECTION,
    where: {
      and: [
        { order: { equals: orderId } },
        { provider: { equals: 'hyp' } },
        { providerTransactionReference: { exists: true } },
        {
          verificationStatus: {
            not_in: ['verified', 'merchant_verified'],
          },
        },
      ],
    },
    sort: '-createdAt',
    limit: 1,
    overrideAccess: true,
  })
  const pending = rows.docs[0]
  if (pending?.providerTransactionReference) {
    const { CommerceError } = await import('@/services/commerce-errors')
    throw new CommerceError(
      'A payment is awaiting gateway confirmation for this order.',
      'payment_pending_confirmation',
      409,
    )
  }
}