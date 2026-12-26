import type { Payload } from 'payload'

import { PAYMENTS_COLLECTION } from '@/lib/constants'

/** Read the reference from a successfully settled and verified provider payment only. */
export async function getVerifiedCommercePaymentReference(
  payload: Payload,
  orderId: number,
): Promise<string | undefined> {
  const rows = await payload.find({
    collection: PAYMENTS_COLLECTION,
    where: {
      and: [
        { order: { equals: orderId } },
        { status: { equals: 'succeeded' } },
        { verificationStatus: { equals: 'verified' } },
      ],
    },
    sort: '-verifiedAt',
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const payment = rows.docs[0]
  return payment?.providerTransactionReference?.trim() || payment?.providerSessionReference?.trim() || undefined
}
