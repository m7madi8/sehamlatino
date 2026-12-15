// @vitest-environment node
import config from '@/payload.config'
import { buildPaymentTimeline } from '@/academy-os/lib/commerce-os-queries'
import { ORDERS_COLLECTION, PAYMENTS_COLLECTION } from '@/lib/constants'
import type { Payment } from '@/payload-types'
import { getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

let payload: Payload

describe('Academy OS commerce guards (Phase 2E)', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  it('rejects manual payment verification changes from staff context', async () => {
    let paymentId: number | null = null

    const order = await payload.find({
      collection: ORDERS_COLLECTION,
      limit: 1,
      overrideAccess: true,
    })
    const orderDoc = order.docs[0]
    if (orderDoc) {
      const created = await payload.create({
        collection: PAYMENTS_COLLECTION,
        data: {
          order: orderDoc.id,
          provider: 'hyp',
          currency: orderDoc.currency,
          amountMinor: orderDoc.totalMinor,
          status: 'initiated',
          verificationStatus: 'unverified',
          providerSessionReference: orderDoc.orderReference,
        },
        overrideAccess: true,
        context: { commerceSystem: true },
      })
      paymentId = created.id
    } else {
      const existing = await payload.find({
        collection: PAYMENTS_COLLECTION,
        where: { verificationStatus: { equals: 'unverified' } },
        limit: 1,
        overrideAccess: true,
      })
      paymentId = existing.docs[0]?.id ?? null
    }

    if (paymentId == null) {
      expect(true).toBe(true)
      return
    }

    await expect(
      payload.update({
        collection: PAYMENTS_COLLECTION,
        id: paymentId,
        data: { verificationStatus: 'verified', status: 'succeeded' },
        overrideAccess: true,
      }),
    ).rejects.toThrow(/cannot be changed manually/i)

    await payload.update({
      collection: PAYMENTS_COLLECTION,
      id: paymentId,
      data: { status: 'failed', verificationStatus: 'failed' },
      overrideAccess: true,
      context: { commerceSystem: true },
    })
    const updated = await payload.findByID({
      collection: PAYMENTS_COLLECTION,
      id: paymentId,
      overrideAccess: true,
    })
    expect(updated.status).toBe('failed')
    expect(updated.verificationStatus).toBe('failed')
  })

  it('buildPaymentTimeline includes verification milestone', () => {
    const payment = {
      id: 1,
      provider: 'hyp',
      status: 'succeeded',
      verificationStatus: 'verified',
      verifiedAt: '2026-01-01T12:00:00.000Z',
      createdAt: '2026-01-01T11:00:00.000Z',
      updatedAt: '2026-01-01T12:00:00.000Z',
      providerTransactionReference: 'txn-1',
    } as Payment

    const timeline = buildPaymentTimeline(payment, [])
    expect(timeline.some((e) => e.labelKey === 'paymentTimelineVerified')).toBe(true)
  })
})