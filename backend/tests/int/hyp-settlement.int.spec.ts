// @vitest-environment node
import config from '@/payload.config'
import {
  COURSES_COLLECTION,
  ORDERS_COLLECTION,
  PAYMENTS_COLLECTION,
  STUDENTS_COLLECTION,
} from '@/lib/constants'
import { normalizeEmail } from '@/lib/normalize-email'
import { createCheckoutOrder } from '@/services/checkout'
import { attachHostedCheckoutToOrder } from '@/services/checkout-hosted-payment'
import {
  applyVerifiedPaymentSettlement,
  PaymentSettlementError,
} from '@/services/commerce-payment-settlement'
import { confirmHypPaymentReturn } from '@/services/hyp-return-confirmation'
import { isSettlementComplete } from '@/services/commerce-payment-state'
import { getConfiguredPaymentProvider } from '@/services/payment-provider'
import { resetEnvCacheForTests } from '@/lib/env'
import { resetHypConfigCacheForTests } from '@/services/hyp'
import type { Course } from '@/payload-types'
import { getPayload, type Payload } from 'payload'

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

let payload: Payload
let staffUser: { id: number; collection: 'users'; role: 'owner' }
const envSnapshot = { ...process.env }

function enableHypTestEnv() {
  process.env.PAYMENT_PROVIDER = 'hyp'
  process.env.APP_ENV = 'test'
  process.env.HYP_PAYMENTS_ENABLED = 'true'
  process.env.HYP_TERMINAL_ID = '0010012345'
  process.env.HYP_API_KEY = 'test-key'
  process.env.HYP_API_PASSP = 'test-pass'
  resetHypConfigCacheForTests()
  resetEnvCacheForTests()
}

function restoreEnv() {
  process.env = { ...envSnapshot }
  resetHypConfigCacheForTests()
  resetEnvCacheForTests()
}

function mockSignFetch() {
  return vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    text: async () => 'action=pay&signature=abc&Amount=110',
  } as Response)
}

const mockVerifyPaid = () =>
  vi.fn().mockResolvedValue({
    verified: true,
    outcome: 'paid',
    ccode: '0',
    raw: 'CCode=0',
  })

describe('Hyp payment settlement (PostgreSQL)', { timeout: 120_000 }, () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const users = await payload.find({ collection: 'users', limit: 1, overrideAccess: true })
    const u = users.docs[0]
    if (!u) throw new Error('No staff user for hyp-settlement tests')
    staffUser = { id: u.id, collection: 'users', role: (u.role as 'owner') ?? 'owner' }
  })

  afterEach(() => {
    restoreEnv()
    vi.restoreAllMocks()
  })

  async function createCommerceReadyCourse(): Promise<Course> {
    const created = await payload.create({
      collection: COURSES_COLLECTION,
      data: {
        slug: `settle-${Date.now()}`,
        title: 'Settlement course',
        status: 'published',
        visibility: 'public',
        purchasable: true,
        pricing: [
          { currency: 'USD', amountMinor: 11000, enabled: true, acceptedForPayment: true },
        ],
        accessDuration: { kind: 'calendar_months', value: 12 },
      },
      locale: 'en',
      overrideAccess: true,
      user: staffUser,
    })
    return payload.update({
      collection: COURSES_COLLECTION,
      id: created.id,
      data: { commercialReady: true, purchasable: true },
      locale: 'en',
      overrideAccess: true,
      user: staffUser,
      context: { preserveCommercialReady: true },
    }) as Promise<Course>
  }

  async function seedCheckout() {
    enableHypTestEnv()
    const course = await createCommerceReadyCourse()
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Settle',
        lastName: 'Test',
        email: normalizeEmail(`settle-${Date.now()}@example.test`),
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `settle-${Date.now()}`,
    })
    const hosted = await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: mockSignFetch(),
    })
    return { student, checkout, hosted, course }
  }

  it('rolls back when payment id invalid (no partial order paid)', async () => {
    const { checkout } = await seedCheckout()
    await expect(
      applyVerifiedPaymentSettlement({
        orderReference: checkout.orderReference,
        paymentId: 9_999_999,
        hypTransactionId: `txn-rollback-${Date.now()}`,
        amountMinor: 11000,
        currency: 'USD',
      }),
    ).rejects.toBeInstanceOf(PaymentSettlementError)

    const order = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    expect(order.docs[0]?.paymentStatus).toBe('unpaid')
  })

  it('serializes concurrent settlement on same payment (one applied, no split brain)', async () => {
    const { checkout, hosted } = await seedCheckout()
    const txnA = `txn-race-a-${Date.now()}`
    const txnB = `txn-race-b-${Date.now()}`
    const results = await Promise.allSettled([
      applyVerifiedPaymentSettlement({
        orderReference: checkout.orderReference,
        paymentId: hosted.paymentId,
        hypTransactionId: txnA,
        amountMinor: 11000,
        currency: 'USD',
      }),
      applyVerifiedPaymentSettlement({
        orderReference: checkout.orderReference,
        paymentId: hosted.paymentId,
        hypTransactionId: txnB,
        amountMinor: 11000,
        currency: 'USD',
      }),
    ])
    expect(results.every((r) => r.status === 'fulfilled')).toBe(true)
    const outcomes = results.map(
      (r) => (r as PromiseFulfilledResult<{ outcome: string }>).value.outcome,
    )
    expect(outcomes.filter((o) => o === 'applied')).toHaveLength(1)
    expect(outcomes.some((o) => o === 'already_complete')).toBe(true)

    const payment = await payload.findByID({
      collection: PAYMENTS_COLLECTION,
      id: hosted.paymentId,
      overrideAccess: true,
    })
    const order = await payload.findByID({
      collection: ORDERS_COLLECTION,
      id: (await orderId(payload, checkout.orderReference))!,
      overrideAccess: true,
    })
    expect(
      isSettlementComplete({
        orderPaymentStatus: order.paymentStatus,
        paymentVerificationStatus: payment.verificationStatus,
      }),
    ).toBe(true)
  })

  it('applies atomic verified settlement (order paid + payment verified)', async () => {
    const { checkout, hosted } = await seedCheckout()
    const txn = `txn-atomic-${Date.now()}`
    const result = await applyVerifiedPaymentSettlement({
      orderReference: checkout.orderReference,
      paymentId: hosted.paymentId,
      hypTransactionId: txn,
      amountMinor: 11000,
      currency: 'USD',
    })
    expect(result.outcome).toBe('applied')

    const order = await payload.findByID({
      collection: ORDERS_COLLECTION,
      id: (await orderId(payload, checkout.orderReference))!,
      overrideAccess: true,
    })
    const payment = await payload.findByID({
      collection: PAYMENTS_COLLECTION,
      id: hosted.paymentId,
      overrideAccess: true,
    })
    expect(
      isSettlementComplete({
        orderPaymentStatus: order.paymentStatus,
        paymentVerificationStatus: payment.verificationStatus,
      }),
    ).toBe(true)
    expect(payment.providerTransactionReference).toBe(txn)
  })

  it('rejects duplicate transaction id for another order context at settlement', async () => {
    const a = await seedCheckout()
    const b = await seedCheckout()
    const txn = `txn-dup-${Date.now()}`
    await applyVerifiedPaymentSettlement({
      orderReference: a.checkout.orderReference,
      paymentId: a.hosted.paymentId,
      hypTransactionId: txn,
      amountMinor: 11000,
      currency: 'USD',
    })
    await expect(
      applyVerifiedPaymentSettlement({
        orderReference: b.checkout.orderReference,
        paymentId: b.hosted.paymentId,
        hypTransactionId: txn,
        amountMinor: 11000,
        currency: 'USD',
      }),
    ).rejects.toMatchObject({ code: 'TRANSACTION_ORDER_MISMATCH' })
  })

  it('returns SETTLEMENT_INCONSISTENT when order paid without verified payment', async () => {
    const { checkout } = await seedCheckout()
    await payload.update({
      collection: ORDERS_COLLECTION,
      id: await orderId(payload, checkout.orderReference),
      data: { paymentStatus: 'paid' },
      overrideAccess: true,
      context: { commerceSystem: true },
    })

    const result = await confirmHypPaymentReturn(
      payload,
      `Id=txn-inc-${Date.now()}&Amount=110&Coin=2&Order=${checkout.orderReference}`,
      { verifyHypRedirect: mockVerifyPaid() },
    )
    expect(result.paid).toBe(false)
    expect(result.pending).toBe(true)
    expect(result.code).toBe('SETTLEMENT_INCONSISTENT')
  })

  it('handles expired order with verified gateway payment as pending review', async () => {
    const { checkout, hosted } = await seedCheckout()
    const past = new Date(Date.now() - 60_000).toISOString()
    await payload.update({
      collection: ORDERS_COLLECTION,
      id: await orderId(payload, checkout.orderReference),
      data: { expiresAt: past },
      overrideAccess: true,
      context: { commerceSystem: true },
    })
    const txn = `txn-exp-${Date.now()}`
    const result = await confirmHypPaymentReturn(
      payload,
      `Id=${txn}&Amount=110&Coin=2&Order=${checkout.orderReference}`,
      { verifyHypRedirect: mockVerifyPaid() },
    )
    expect(result.code).toBe('ORDER_EXPIRED_PAYMENT_RECEIVED')
    expect(result.pending).toBe(true)
    expect(result.paid).toBe(false)

    const order = await payload.findByID({
      collection: ORDERS_COLLECTION,
      id: await orderId(payload, checkout.orderReference),
      overrideAccess: true,
    })
    expect(order.paymentStatus).not.toBe('paid')
    const payment = await payload.findByID({
      collection: PAYMENTS_COLLECTION,
      id: hosted.paymentId,
      overrideAccess: true,
    })
    expect(payment.providerTransactionReference).toBe(txn)
    expect(payment.verificationStatus).toBe('unverified')
  })

  it('keeps VERIFY-paid return pending (not failed) when Currency cannot be mapped (M2)', async () => {
    const { checkout, hosted } = await seedCheckout()
    const txn = `txn-badcur-${Date.now()}`
    const result = await confirmHypPaymentReturn(
      payload,
      `Id=${txn}&Amount=110&Currency=XXX&Order=${checkout.orderReference}`,
      { verifyHypRedirect: mockVerifyPaid() },
    )
    expect(result.code).toBe('CURRENCY_MISMATCH')
    expect(result.pending).toBe(true)
    expect(result.paid).toBe(false)
    expect(result.invalid).toBe(false)

    const order = await payload.findByID({
      collection: ORDERS_COLLECTION,
      id: await orderId(payload, checkout.orderReference),
      overrideAccess: true,
    })
    expect(order.paymentStatus).toBe('processing')
    const payment = await payload.findByID({
      collection: PAYMENTS_COLLECTION,
      id: hosted.paymentId,
      overrideAccess: true,
    })
    expect(payment.verificationStatus).toBe('unverified')
    expect(payment.status).not.toBe('failed')
  })

  it('settles when VERIFY paid and redirect omits currency fields (uses order currency from SIGN)', async () => {
    const { checkout } = await seedCheckout()
    const result = await confirmHypPaymentReturn(
      payload,
      `Id=txn-nocur-${Date.now()}&Amount=110&Order=${checkout.orderReference}`,
      { verifyHypRedirect: mockVerifyPaid() },
    )
    expect(result.code).toBe('PAID_CONFIRMED')
    expect(result.paid).toBe(true)
    expect(result.pending).toBe(false)
    expect(result.invalid).toBe(false)
  })

  it('allows new initiated attempt after failed payment (retry path)', async () => {
    const { checkout, hosted, student } = await seedCheckout()
    await payload.update({
      collection: PAYMENTS_COLLECTION,
      id: hosted.paymentId,
      data: { status: 'failed', verificationStatus: 'failed' },
      overrideAccess: true,
      context: { commerceSystem: true },
    })
    const retry = await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: mockSignFetch(),
    })
    expect(retry.paymentId).not.toBe(hosted.paymentId)

    const txn = `txn-retry-${Date.now()}`
    const result = await confirmHypPaymentReturn(
      payload,
      `Id=${txn}&Amount=110&Coin=2&Order=${checkout.orderReference}`,
      { verifyHypRedirect: mockVerifyPaid() },
    )
    expect(result.paid).toBe(true)
    expect(result.code).toBe('PAID_CONFIRMED')

    const followUp = await confirmHypPaymentReturn(
      payload,
      `Id=txn-old-${Date.now()}&Amount=110&Coin=2&Order=${checkout.orderReference}`,
      { verifyHypRedirect: mockVerifyPaid() },
    )
    expect(followUp.paid).toBe(true)
    expect(followUp.code).toBe('ALREADY_PAID')
    expect(followUp.alreadyConfirmed).toBe(true)
  })

  it('rejects stale payment attempt after prior failure without matching txn (H2)', async () => {
    const { checkout, hosted } = await seedCheckout()
    await payload.update({
      collection: PAYMENTS_COLLECTION,
      id: hosted.paymentId,
      data: { status: 'failed', verificationStatus: 'failed' },
      overrideAccess: true,
      context: { commerceSystem: true },
    })
    const result = await confirmHypPaymentReturn(
      payload,
      `Id=txn-stale-${Date.now()}&Amount=110&Coin=2&Order=${checkout.orderReference}`,
      { verifyHypRedirect: mockVerifyPaid() },
    )
    expect(result.code).toBe('STALE_PAYMENT_ATTEMPT')
    expect(result.paid).toBe(false)
  })

  it('recovers erroneous decline when failed payment already stores the same Hyp txn id', async () => {
    const { checkout, hosted } = await seedCheckout()
    const txn = `txn-err-decline-${Date.now()}`
    await payload.update({
      collection: PAYMENTS_COLLECTION,
      id: hosted.paymentId,
      data: {
        status: 'failed',
        verificationStatus: 'failed',
        providerTransactionReference: txn,
      },
      overrideAccess: true,
      context: { commerceSystem: true },
    })
    await payload.update({
      collection: ORDERS_COLLECTION,
      id: await orderId(payload, checkout.orderReference),
      data: { paymentStatus: 'failed' },
      overrideAccess: true,
      context: { commerceSystem: true },
    })

    const raw = `Id=${txn}&Amount=110&Currency=2&Coin=2&Order=${checkout.orderReference}&Fild1=${checkout.orderReference}`
    const first = await confirmHypPaymentReturn(payload, raw, { verifyHypRedirect: mockVerifyPaid() })
    expect(first.paid).toBe(true)
    expect(first.code).toBe('PAID_CONFIRMED')

    const second = await confirmHypPaymentReturn(payload, raw, { verifyHypRedirect: mockVerifyPaid() })
    expect(second.paid).toBe(true)
    expect(second.alreadyConfirmed).toBe(true)
    expect(second.code).toBe('ALREADY_PAID')
  })

  it('blocks second hosted SIGN while unsettled Hyp txn is stored on order', async () => {
    const { checkout, hosted, student } = await seedCheckout()
    const txn = `537${String(Date.now()).padStart(9, '0').slice(-6)}`
    await payload.update({
      collection: PAYMENTS_COLLECTION,
      id: hosted.paymentId,
      data: {
        status: 'failed',
        verificationStatus: 'failed',
        providerTransactionReference: txn,
      },
      overrideAccess: true,
      context: { commerceSystem: true },
    })
    await expect(
      attachHostedCheckoutToOrder(payload, student, checkout, { hypFetch: mockSignFetch() }),
    ).rejects.toMatchObject({ code: 'payment_pending_confirmation' })
  })

  it('parallel returns same txn idempotent via PostgreSQL locking', async () => {
    const { checkout } = await seedCheckout()
    const txn = `txn-par-${Date.now()}`
    const raw = `Id=${txn}&Amount=110&Coin=2&Order=${checkout.orderReference}`
    const verify = mockVerifyPaid()
    const [a, b] = await Promise.all([
      confirmHypPaymentReturn(payload, raw, { verifyHypRedirect: verify }),
      confirmHypPaymentReturn(payload, raw, { verifyHypRedirect: verify }),
    ])
    expect(a.paid || b.paid).toBe(true)
    expect([a.code, b.code]).toContain('PAID_CONFIRMED')
    expect([a.code, b.code].filter((c) => c === 'ALREADY_PAID' || c === 'PAID_CONFIRMED').length).toBe(2)
  })

  it('M9 — hyp provider unconfigured when HYP not operational', () => {
    process.env.PAYMENT_PROVIDER = 'hyp'
    process.env.PAYMENT_API_KEY = 'legacy-key'
    delete process.env.HYP_PAYMENTS_ENABLED
    resetHypConfigCacheForTests()
    resetEnvCacheForTests()
    expect(getConfiguredPaymentProvider()).toBe('unconfigured')
  })
})

async function orderId(payload: Payload, orderReference: string): Promise<number> {
  const rows = await payload.find({
    collection: ORDERS_COLLECTION,
    where: { orderReference: { equals: orderReference } },
    limit: 1,
    overrideAccess: true,
  })
  return rows.docs[0]!.id
}