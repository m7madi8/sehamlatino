import type { Payload } from 'payload'

import { PAYMENTS_COLLECTION } from '@/lib/constants'
import {
  isPaymentProofSettled,
  isSettlementComplete,
  orderExpired,
} from '@/services/commerce-payment-state'
import type { Order } from '@/payload-types'

export type StudentOrderPaymentState = {
  expiresAt: string | null
  orderExpired: boolean
  paymentVerificationStatus: 'unverified' | 'verified' | 'merchant_verified' | 'failed' | null
  paymentSettled: boolean
}

export async function resolveStudentOrderPaymentState(
  payload: Payload,
  order: Order,
): Promise<StudentOrderPaymentState> {
  const expiresAt = order.expiresAt ?? null
  const expired = orderExpired(expiresAt)

  const proofRows = await payload.find({
    collection: PAYMENTS_COLLECTION,
    where: {
      and: [
        { order: { equals: order.id } },
        {
          or: [
            { verificationStatus: { equals: 'verified' } },
            { verificationStatus: { equals: 'merchant_verified' } },
          ],
        },
      ],
    },
    sort: '-verifiedAt',
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const proof = proofRows.docs[0]

  let paymentVerificationStatus: StudentOrderPaymentState['paymentVerificationStatus'] = null
  if (proof?.verificationStatus === 'verified' || proof?.verificationStatus === 'merchant_verified') {
    paymentVerificationStatus = proof.verificationStatus
  } else {
    const latest = await payload.find({
      collection: PAYMENTS_COLLECTION,
      where: { order: { equals: order.id } },
      sort: '-createdAt',
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    const pay = latest.docs[0]
    if (pay?.verificationStatus === 'failed') paymentVerificationStatus = 'failed'
    else if (pay) paymentVerificationStatus = 'unverified'
  }

  const paymentSettled = isSettlementComplete({
    orderPaymentStatus: order.paymentStatus ?? 'unpaid',
    paymentVerificationStatus:
      paymentVerificationStatus && isPaymentProofSettled(paymentVerificationStatus)
        ? paymentVerificationStatus
        : paymentVerificationStatus ?? 'unverified',
  })

  return {
    expiresAt,
    orderExpired: expired,
    paymentVerificationStatus,
    paymentSettled,
  }
}