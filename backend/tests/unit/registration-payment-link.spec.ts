import { describe, expect, it, vi } from 'vitest'

import { hashRegistrationPaymentLinkToken, resolveRegistrationPaymentLink } from '@/lib/registration-payment-link'
import { registrationPaymentLinkResponse } from '@/app/(frontend)/pay/[token]/route'

const token = 'b'.repeat(64)

function fakePayload(overrides: Record<string, unknown> = {}, latestPaymentId = 12) {
  const request = {
    id: 44,
    status: 'payment_pending',
    paymentLinkTokenHash: hashRegistrationPaymentLinkToken(token),
    paymentLinkPayment: 12,
    linkedOrder: 8,
    paymentLinkUrl: 'https://pay.hyp.co.il/p/?Order=TEST-44',
    ...overrides,
  }
  const payment = { id: 12, order: 8, status: 'initiated', verificationStatus: 'unverified' }
  const order = {
    id: 8,
    orderStatus: 'pending',
    paymentStatus: 'unpaid',
    expiresAt: '2030-01-01T00:00:00.000Z',
  }
  return {
    find: vi.fn(async (args: { collection: string }) => ({
      docs: args.collection === 'registration-requests'
        ? [request]
        : args.limit === 1 && args.sort ? [{ ...payment, id: latestPaymentId }] : [payment],
    })),
    findByID: vi.fn(async ({ collection }: { collection: string }) => collection === 'payments' ? payment : order),
  } as never
}

describe('registration payment links', () => {
  it('redirects to the stored validated Hyp checkout URL without caching', async () => {
    const payload = fakePayload()
    const result = await resolveRegistrationPaymentLink(payload, token, Date.parse('2029-01-01T00:00:00.000Z'))
    expect(result).toEqual({ ok: true, checkoutUrl: 'https://pay.hyp.co.il/p/?Order=TEST-44' })
    const response = registrationPaymentLinkResponse(result)
    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe('https://pay.hyp.co.il/p/?Order=TEST-44')
    expect(response.headers.get('cache-control')).toContain('no-store')
  })

  it('rejects invalid, expired, paid, and replaced links with a localized unavailable page', async () => {
    expect((await resolveRegistrationPaymentLink(fakePayload(), 'bad')).reason).toBe('invalid')
    expect((await resolveRegistrationPaymentLink(fakePayload(), token, Date.parse('2031-01-01T00:00:00.000Z'))).reason).toBe('expired')
    expect((await resolveRegistrationPaymentLink(fakePayload({ status: 'paid' }), token)).reason).toBe('paid')
    expect((await resolveRegistrationPaymentLink(fakePayload({}, 13), token)).reason).toBe('replaced')
    expect((await resolveRegistrationPaymentLink(fakePayload({ paymentLinkUrl: 'https://evil.example/pay' }), token)).reason).toBe('invalid')
    const response = registrationPaymentLinkResponse({ ok: false, reason: 'replaced' })
    expect(response.status).toBe(410)
    expect(await response.text()).toContain('رابط الدفع غير متاح')
  })
})
