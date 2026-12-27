// @vitest-environment node
import {
  encryptHypReturnQuery,
  decryptHypReturnQuery,
  sha256HypReturnQuery,
} from '@/lib/hyp-return-evidence-cipher'
import config from '@/payload.config'
import {
  COURSES_COLLECTION,
  ENROLLMENTS_COLLECTION,
  ORDERS_COLLECTION,
  PAYMENTS_COLLECTION,
  STUDENTS_COLLECTION,
} from '@/lib/constants'
import { CommerceError } from '@/services/commerce-errors'
import { withPgTransaction } from '@/lib/pg-pool'
import { GET as hypReturnGET } from '@/server/academy-v1/routes/payment/hyp/return'
import { runHypPaymentRecoveryWorker } from '@/services/hyp-payment-recovery-worker'
import {
  HYP_RETURN_ORDER_LIMIT,
  peekHypReturnOrderRateLimit,
} from '@/services/hyp-return-public-rate-limit'
import {
  orderHasBlockingHypEvidence,
  purgeResolvedHypReturnEvidenceOlderThan,
  saveOrReuseHypReturnEvidence,
  decryptEvidenceQuery,
} from '@/services/hyp-return-evidence-store'
import { attachHostedCheckoutToOrder } from '@/services/checkout-hosted-payment'
import { createCheckoutOrder } from '@/services/checkout'
import { confirmHypPaymentReturn } from '@/services/hyp-return-confirmation'
import { createGiftCheckout } from '@/services/gift-checkout'
import { purchaseEnrollmentSourceReference } from '@/services/commerce-order-fulfillment'
import { resetEnvCacheForTests } from '@/lib/env'
import { resetHypConfigCacheForTests } from '@/services/hyp'
import { GIFT_PRODUCTS_COLLECTION } from '@/lib/constants'
import { normalizeEmail } from '@/lib/normalize-email'
import { getPayload, type Payload } from 'payload'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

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

describe('Hyp payment recovery evidence', { timeout: 120_000 }, () => {
  let payload: Payload

  beforeAll(async () => {
    enableHypTestEnv()
    payload = await getPayload({ config: await config })
  })

  afterEach(() => {
    restoreEnv()
    vi.restoreAllMocks()
  })

  it('encrypts and decrypts return query without logging plaintext', () => {
    const raw = 'Id=1&CCode=0&Amount=3.35&Currency=1&Coin=1&Order=SEA-1&Fild1=SEA-1'
    const enc = encryptHypReturnQuery(raw)
    expect(enc).not.toContain('Sign')
    expect(decryptHypReturnQuery(enc)).toBe(raw)
    expect(sha256HypReturnQuery(raw)).toHaveLength(64)
  })

  it('deduplicates evidence rows by order reference and query hash', async () => {
    enableHypTestEnv()
    const course = await payload.create({
      collection: COURSES_COLLECTION,
      data: {
        slug: `rec-${Date.now()}`,
        title: 'Recovery',
        status: 'published',
        visibility: 'public',
        purchasable: true,
        pricing: [{ currency: 'USD', amountMinor: 11000, enabled: true, acceptedForPayment: true }],
        accessDuration: { kind: 'calendar_months', value: 12 },
      },
      locale: 'en',
      overrideAccess: true,
    })
    await payload.update({
      collection: COURSES_COLLECTION,
      id: course.id,
      data: { commercialReady: true },
      locale: 'en',
      overrideAccess: true,
      context: { preserveCommercialReady: true },
    })
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Rec',
        lastName: 'Test',
        email: normalizeEmail(`rec-${Date.now()}@example.test`),
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `rec-${Date.now()}`,
    })
  await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => 'action=pay&signature=abc',
      } as Response),
    })

    const raw = `Id=rec-${Date.now()}&Amount=110&Currency=2&Coin=2&Order=${checkout.orderReference}&Fild1=${checkout.orderReference}`
    const a = await saveOrReuseHypReturnEvidence({
      orderReference: checkout.orderReference,
      orderId: (
        await payload.find({
          collection: ORDERS_COLLECTION,
          where: { orderReference: { equals: checkout.orderReference } },
          limit: 1,
          overrideAccess: true,
        })
      ).docs[0]!.id,
      rawQuery: raw,
    })
    const b = await saveOrReuseHypReturnEvidence({
      orderReference: checkout.orderReference,
      rawQuery: raw,
    })
    expect(a.ok && b.ok).toBe(true)
    if (a.ok && b.ok) {
      expect(a.row.id).toBe(b.row.id)
      expect(b.created).toBe(false)
      expect(decryptEvidenceQuery(a.row)).toBe(raw)
    }

    const verifyMock = vi.fn().mockResolvedValue({
      verified: false,
      outcome: 'retryable',
      ccode: '999',
      raw: 'CCode=999',
    })
    const first = await confirmHypPaymentReturn(payload, raw, { verifyHypRedirect: verifyMock })
    expect(first.pending).toBe(true)
    const order = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    expect(order.docs[0]?.paymentStatus).toBe('processing')
    const pays = await payload.find({
      collection: PAYMENTS_COLLECTION,
      where: { order: { equals: order.docs[0]!.id } },
      limit: 1,
      overrideAccess: true,
    })
    expect(pays.docs[0]?.providerTransactionReference).toBeFalsy()
  })

  it('blocks second hosted checkout while evidence is retrying', async () => {
    enableHypTestEnv()
    const course = await payload.create({
      collection: COURSES_COLLECTION,
      data: {
        slug: `blk-${Date.now()}`,
        title: 'Block',
        status: 'published',
        visibility: 'public',
        purchasable: true,
        pricing: [{ currency: 'USD', amountMinor: 11000, enabled: true, acceptedForPayment: true }],
        accessDuration: { kind: 'calendar_months', value: 12 },
      },
      locale: 'en',
      overrideAccess: true,
    })
    await payload.update({
      collection: COURSES_COLLECTION,
      id: course.id,
      data: { commercialReady: true },
      locale: 'en',
      overrideAccess: true,
      context: { preserveCommercialReady: true },
    })
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Blk',
        lastName: 'Pay',
        email: normalizeEmail(`blk-${Date.now()}@example.test`),
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `blk-${Date.now()}`,
    })
    const sign = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => 'action=pay&signature=abc',
    } as Response)
    await attachHostedCheckoutToOrder(payload, student, checkout, { hypFetch: sign })

    const raw = `Id=blk-${Date.now()}&Amount=110&Coin=2&Order=${checkout.orderReference}`
    await saveOrReuseHypReturnEvidence({ orderReference: checkout.orderReference, rawQuery: raw })
    expect(await orderHasBlockingHypEvidence(checkout.orderReference)).toBe(true)

    await expect(
      attachHostedCheckoutToOrder(payload, student, checkout, { hypFetch: sign }),
    ).rejects.toBeInstanceOf(CommerceError)
    await expect(
      attachHostedCheckoutToOrder(payload, student, checkout, { hypFetch: sign }),
    ).rejects.toMatchObject({ code: 'payment_pending_confirmation', status: 409 })
  })

  it('forged browser decline does not mark order failed', async () => {
    enableHypTestEnv()
    const course = await payload.create({
      collection: COURSES_COLLECTION,
      data: {
        slug: `frg-${Date.now()}`,
        title: 'Forge',
        status: 'published',
        visibility: 'public',
        purchasable: true,
        pricing: [{ currency: 'USD', amountMinor: 11000, enabled: true, acceptedForPayment: true }],
        accessDuration: { kind: 'calendar_months', value: 12 },
      },
      locale: 'en',
      overrideAccess: true,
    })
    await payload.update({
      collection: COURSES_COLLECTION,
      id: course.id,
      data: { commercialReady: true },
      locale: 'en',
      overrideAccess: true,
      context: { preserveCommercialReady: true },
    })
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Frg',
        lastName: 'User',
        email: normalizeEmail(`frg-${Date.now()}@example.test`),
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `frg-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => 'action=pay&signature=abc',
      } as Response),
    })

    const raw = `Id=frg-${Date.now()}&CCode=1&Amount=110&Coin=2&Order=${checkout.orderReference}`
    const result = await confirmHypPaymentReturn(payload, raw, {
      verifyHypRedirect: vi.fn().mockResolvedValue({
        verified: false,
        outcome: 'needs_review',
        ccode: '1',
        raw: 'CCode=1',
      }),
    })
    expect(result.declined).toBe(false)
    expect(result.paid).toBe(false)
    expect(result.pending).toBe(true)

    const order = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    expect(order.docs[0]?.paymentStatus).not.toBe('failed')
  })

  async function seedPaidCourseCheckout() {
    const course = await payload.create({
      collection: COURSES_COLLECTION,
      data: {
        slug: `wkr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: 'Worker',
        status: 'published',
        visibility: 'public',
        purchasable: true,
        pricing: [{ currency: 'USD', amountMinor: 11000, enabled: true, acceptedForPayment: true }],
        accessDuration: { kind: 'calendar_months', value: 12 },
      },
      locale: 'en',
      overrideAccess: true,
    })
    await payload.update({
      collection: COURSES_COLLECTION,
      id: course.id,
      data: { commercialReady: true },
      locale: 'en',
      overrideAccess: true,
      context: { preserveCommercialReady: true },
    })
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Wkr',
        lastName: 'Run',
        email: normalizeEmail(`wkr-${Date.now()}@example.test`),
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `wkr-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => 'action=pay&signature=abc',
      } as Response),
    })
    return { checkout, student, course }
  }

  it('worker claims evidence after VERIFY outage then settles and fulfills once', async () => {
    enableHypTestEnv()
    const { checkout } = await seedPaidCourseCheckout()
    const txn = `wkr-txn-${Date.now()}`
    const raw = `Id=${txn}&CCode=0&Amount=110&Coin=2&Order=${checkout.orderReference}`
    let verifyCalls = 0
    const verifyMock = vi.fn().mockImplementation(async () => {
      verifyCalls += 1
      if (verifyCalls === 1) {
        return {
          verified: false,
          outcome: 'retryable',
          ccode: '999',
          raw: 'CCode=999',
        }
      }
      return {
        verified: true,
        outcome: 'paid',
        ccode: '0',
        raw: 'CCode=0',
      }
    })

    const first = await confirmHypPaymentReturn(payload, raw, { verifyHypRedirect: verifyMock })
    expect(first.pending).toBe(true)

    await withPgTransaction(async (client) => {
      await client.query(
        `UPDATE hyp_return_evidence
         SET next_attempt_at = now() + interval '7 days'
         WHERE order_reference <> $1`,
        [checkout.orderReference],
      )
      await client.query(
        `UPDATE hyp_return_evidence
         SET next_attempt_at = now() - interval '1 minute',
             lease_expires_at = NULL,
             lease_token = NULL,
             state = 'retrying'
         WHERE order_reference = $1`,
        [checkout.orderReference],
      )
    })

    const summary = await runHypPaymentRecoveryWorker(payload, {
      forceEnabled: true,
      confirmDeps: { verifyHypRedirect: verifyMock },
    })
    expect(summary.evidenceProcessed).toBeGreaterThanOrEqual(1)
    expect(summary.evidenceSettled).toBeGreaterThanOrEqual(1)

    const order = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    expect(order.docs[0]?.paymentStatus).toBe('paid')
    expect(order.docs[0]?.fulfillmentStatus).toBe('fulfilled')

    const enrollments = await payload.find({
      collection: ENROLLMENTS_COLLECTION,
      where: {
        sourceReference: { equals: purchaseEnrollmentSourceReference(checkout.orderReference) },
      },
      limit: 10,
      overrideAccess: true,
    })
    expect(enrollments.totalDocs).toBe(1)

    const replay = await runHypPaymentRecoveryWorker(payload, {
      forceEnabled: true,
      confirmDeps: { verifyHypRedirect: verifyMock },
    })
    expect(replay.evidenceSettled).toBe(0)
    expect(verifyCalls).toBe(2)
  })

  it('retries VERIFY after outage using the same preserved raw query bytes', async () => {
    enableHypTestEnv()
    const { checkout } = await seedPaidCourseCheckout()
    const txn = `wkr-txn-${Date.now()}`
    const raw = `Id=${txn}&CCode=0&Amount=110&Coin=2&Order=${checkout.orderReference}`
    const verifyMock = vi
      .fn()
      .mockResolvedValueOnce({
        verified: false,
        outcome: 'retryable',
        ccode: '999',
        raw: 'CCode=999',
      })
      .mockResolvedValueOnce({
        verified: true,
        outcome: 'paid',
        ccode: '0',
        raw: 'CCode=0',
      })

    const first = await confirmHypPaymentReturn(payload, raw, { verifyHypRedirect: verifyMock })
    expect(first.pending).toBe(true)

    const second = await confirmHypPaymentReturn(payload, raw, { verifyHypRedirect: verifyMock })
    expect(second.paid).toBe(true)

    const order = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    expect(order.docs[0]?.paymentStatus).toBe('paid')
    expect(verifyMock.mock.calls.length).toBeGreaterThanOrEqual(2)
    const firstCallArg = verifyMock.mock.calls[0]?.[0] as string
    const lastCallArg = verifyMock.mock.calls.at(-1)?.[0] as string
    expect(firstCallArg).toBe(raw)
    expect(lastCallArg).toBe(raw)

    const evidence = await withPgTransaction(async (client) =>
      client.query<{ query_ciphertext: string }>(
        `SELECT query_ciphertext FROM hyp_return_evidence WHERE order_reference = $1 LIMIT 1`,
        [checkout.orderReference],
      ),
    )
    expect(decryptHypReturnQuery(evidence.rows[0]?.query_ciphertext)).toBe(raw)
  })

  it('concurrent returns settle once with one enrollment', async () => {
    enableHypTestEnv()
    const { checkout } = await seedPaidCourseCheckout()
    const txn = `race-${Date.now()}`
    const raw = `Id=${txn}&CCode=0&Amount=110&Coin=2&Order=${checkout.orderReference}`
    const verifyMock = vi.fn().mockResolvedValue({
      verified: true,
      outcome: 'paid',
      ccode: '0',
      raw: 'CCode=0',
    })
    const deps = { verifyHypRedirect: verifyMock }
    const results = await Promise.all([
      confirmHypPaymentReturn(payload, raw, deps),
      confirmHypPaymentReturn(payload, raw, deps),
      confirmHypPaymentReturn(payload, raw, deps),
    ])
    expect(results.filter((r) => r.paid).length).toBeGreaterThanOrEqual(1)
    const order = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    const enr = await payload.find({
      collection: ENROLLMENTS_COLLECTION,
      where: {
        sourceReference: { equals: purchaseEnrollmentSourceReference(checkout.orderReference) },
      },
      limit: 5,
      overrideAccess: true,
    })
    expect(enr.totalDocs).toBe(1)
  })

  it('purges resolved evidence ciphertext after retention window', async () => {
    enableHypTestEnv()
    const { checkout } = await seedPaidCourseCheckout()
    const raw = `Id=purge-${Date.now()}&Amount=110&Coin=2&Order=${checkout.orderReference}`
    const saved = await saveOrReuseHypReturnEvidence({
      orderReference: checkout.orderReference,
      rawQuery: raw,
    })
    expect(saved.ok).toBe(true)
    if (!saved.ok) return
    await withPgTransaction(async (client) => {
      await client.query(
        `UPDATE hyp_return_evidence
         SET state = 'resolved', resolved_at = now() - interval '31 days', query_ciphertext = 'v1.x.y.z'
         WHERE id = $1`,
        [saved.row.id],
      )
    })
    const purged = await purgeResolvedHypReturnEvidenceOlderThan(30)
    expect(purged).toBeGreaterThanOrEqual(1)
    const left = await withPgTransaction(async (client) =>
      client.query(`SELECT id FROM hyp_return_evidence WHERE id = $1`, [saved.row.id]),
    )
    expect(left.rowCount).toBe(0)
  })

  it('gift VERIFY path issues gift once when VERIFY succeeds', async () => {
    enableHypTestEnv()
    const catalog = await payload.find({
      collection: GIFT_PRODUCTS_COLLECTION,
      where: { slug: { equals: 'online-course-gift' } },
      limit: 1,
      overrideAccess: true,
    })
    const gift = catalog.docs[0]
    if (!gift) {
      expect.fail('Seed online-course-gift via gift-commerce fixtures')
    }
    const buyer = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Gift',
        lastName: 'Buyer',
        email: normalizeEmail(`gift-rec-${Date.now()}@example.test`),
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const checkout = await createGiftCheckout(payload, buyer, {
      giftSlug: gift.slug,
      currency: 'USD',
      deliveryChannel: 'email',
      senderName: 'Gift Sender',
      senderEmail: 'gift-sender@example.test',
      senderWhatsAppCountryCode: '+972',
      senderWhatsAppNationalNumber: '509998877',
      recipientName: 'Recipient',
      recipientEmail: 'recipient@example.test',
      idempotencyKey: `gift-rec-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, buyer, checkout, {
      hypFetch: vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => 'action=pay&signature=abc',
      } as Response),
    })
    const txn = `gift-txn-${Date.now()}`
    const raw = `Id=${txn}&Amount=110&Coin=2&Order=${checkout.orderReference}`
    const paid = await confirmHypPaymentReturn(payload, raw, {
      verifyHypRedirect: vi.fn().mockResolvedValue({
        verified: true,
        outcome: 'paid',
        ccode: '0',
        raw: 'CCode=0',
      }),
    })
    expect(paid.paid).toBe(true)
    const order = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    expect(order.docs[0]?.fulfillmentStatus).toBe('fulfilled')
  })

  it('recovery worker replays fulfillment when settlement ran without fulfillment', async () => {
    enableHypTestEnv()
    const { checkout } = await seedPaidCourseCheckout()
    const txn = `ful-${Date.now()}`
    const raw = `Id=${txn}&CCode=0&Amount=110&Coin=2&Order=${checkout.orderReference}`
    await confirmHypPaymentReturn(payload, raw, {
      verifyHypRedirect: vi.fn().mockResolvedValue({
        verified: true,
        outcome: 'paid',
        ccode: '0',
        raw: 'CCode=0',
      }),
      runFulfillment: false,
    })
    const orderBefore = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    expect(orderBefore.docs[0]?.paymentStatus).toBe('paid')
    expect(orderBefore.docs[0]?.fulfillmentStatus).toBe('unfulfilled')
    await runHypPaymentRecoveryWorker(payload, { forceEnabled: true })
    const orderAfter = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    expect(orderAfter.docs[0]?.fulfillmentStatus).toBe('fulfilled')
  })

  it('public return route rate-limits excessive replays per order', async () => {
    enableHypTestEnv()
    process.env.FRONTEND_URL = process.env.FRONTEND_URL ?? 'http://localhost:3000'
    const orderRef = 'SEA-RATELIMIT-TEST-REF'
    const base = `http://localhost/api/academy/v1/payment/hyp/return?Order=${orderRef}&Id=1&Amount=1`
  for (let i = 0; i < HYP_RETURN_ORDER_LIMIT + 2; i += 1) {
      await peekHypReturnOrderRateLimit(orderRef)
    }
    const limited = await peekHypReturnOrderRateLimit(orderRef)
    expect(limited.allowed).toBe(false)

    const res = await hypReturnGET(
      new Request(`${base}&n=${Date.now()}`, {
        headers: { 'x-forwarded-for': '203.0.113.10' },
      }),
    )
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toMatch(/payment=pending/)
  })
})