import { describe, expect, it } from 'vitest'

import { listHypPaymentsRequiringStaffReview } from '@/services/hyp-payment-review-queue'

function hoursAgo(n: number): string {
  return new Date(Date.now() - n * 3600_000).toISOString()
}

describe('listHypPaymentsRequiringStaffReview', () => {
  it('includes stale unverified hyp attempts on unpaid orders only', async () => {
    const payload = {
      find: async () => ({
        docs: [
          {
            id: 1,
            createdAt: hoursAgo(5),
            verificationStatus: 'unverified',
            status: 'initiated',
            amountMinor: 290,
            currency: 'ILS',
            providerTransactionReference: null,
            order: {
              orderReference: 'SEA-OPEN',
              paymentStatus: 'unpaid',
              items: [{ productType: 'studio_service' }],
              registrationRequest: null,
            },
          },
          {
            id: 2,
            createdAt: hoursAgo(5),
            verificationStatus: 'unverified',
            status: 'initiated',
            amountMinor: 100,
            currency: 'ILS',
            providerTransactionReference: null,
            order: {
              orderReference: 'SEA-PAID',
              paymentStatus: 'paid',
              items: [{ productType: 'online_course' }],
              registrationRequest: null,
            },
          },
          {
            id: 3,
            createdAt: hoursAgo(0),
            verificationStatus: 'unverified',
            status: 'initiated',
            amountMinor: 100,
            currency: 'ILS',
            providerTransactionReference: null,
            order: {
              orderReference: 'SEA-FRESH',
              paymentStatus: 'unpaid',
              items: [{ productType: 'gift_product' }],
              registrationRequest: null,
            },
          },
        ],
      }),
      findByID: async () => null,
    } as never

    const rows = await listHypPaymentsRequiringStaffReview(payload, { staleAfterHours: 2 })
    expect(rows.map((r) => r.orderReference)).toEqual(['SEA-OPEN'])
    expect(rows[0]?.reviewReason).toBe('stale_unverified_attempt')
  })
})