// @vitest-environment node
import config from '@/payload.config'
import { POST as checkoutPOST } from '@/server/academy-v1/routes/checkout/sessions'
import { GET as hypReturnGET } from '@/server/academy-v1/routes/payment/hyp/return'
import {
  COURSES_COLLECTION,
  COMMERCE_INVOICES_COLLECTION,
  ENROLLMENTS_COLLECTION,
  NOTIFICATION_OUTBOX_COLLECTION,
  ORDERS_COLLECTION,
  PAYMENTS_COLLECTION,
  STUDENTS_COLLECTION,
} from '@/lib/constants'
import { normalizeEmail } from '@/lib/normalize-email'
import { resetEnvCacheForTests } from '@/lib/env'
import { attachHostedCheckoutToOrder } from '@/services/checkout-hosted-payment'
import { createCheckoutOrder } from '@/services/checkout'
import { confirmHypPaymentReturn } from '@/services/hyp-return-confirmation'
import { resetHypConfigCacheForTests } from '@/services/hyp'
import type { Course } from '@/payload-types'
import { getPayload, type Payload } from 'payload'
import { mintStudentSessionCookie } from '../helpers/student-session-cookie'

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

let payload: Payload
let staffUser: { id: number; collection: 'users'; role: 'owner' }
const envSnapshot = { ...process.env }

function mockHypSignFetch(signed = 'action=pay&signature=abc123&Amount=110') {
  return vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    text: async () => signed,
  } as Response)
}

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

async function createCommerceReadyCourse(): Promise<Course> {
  const created = await payload.create({
    collection: COURSES_COLLECTION,
    data: {
      slug: `hyp-co-${Date.now()}`,
      title: 'Hyp checkout course',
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
    data: { commercialReady: true, purchasable: true, title: 'Hyp checkout course' },
    locale: 'en',
    overrideAccess: true,
    user: staffUser,
    context: { preserveCommercialReady: true },
  }) as Promise<Course>
}

async function createActiveStudent(label: string) {
  const email = normalizeEmail(`${label}-${Date.now()}@example.test`)
  const student = await payload.create({
    collection: STUDENTS_COLLECTION,
    data: {
      firstName: 'Hyp',
      lastName: label,
      email,
      password: 'SehamTest2026!',
      accountStatus: 'active',
    },
    overrideAccess: true,
  })
  const cookie = await mintStudentSessionCookie(payload, { id: student.id, email })
  return { student, cookie, email }
}

describe('Hyp checkout + return (Phase 2A)', { timeout: 120_000 }, () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const admin = await payload.create({
      collection: 'users',
      data: {
        email: `owner-hyp-co-${Date.now()}@test.seham`,
        password: 'SehamAdminTest2026!',
        role: 'owner',
      },
      overrideAccess: true,
    })
    staffUser = { id: admin.id, collection: 'users', role: 'owner' }
  })

  afterEach(() => {
    restoreEnv()
    vi.restoreAllMocks()
  })

  it('creates a direct checkout session for a commercially ready course (mock SIGN)', async () => {
    enableHypTestEnv()
    const course = await createCommerceReadyCourse()
    const { cookie } = await createActiveStudent('checkout-ok')
    vi.stubGlobal('fetch', mockHypSignFetch('action=pay&signature=ok&Amount=110'))

    const res = await checkoutPOST(
      new Request('http://localhost:3000/api/academy/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          cookie,
          'Content-Type': 'application/json',
          'Idempotency-Key': `hyp-ok-${Date.now()}`,
          origin: process.env.FRONTEND_URL ?? 'http://localhost:3000',
        },
        body: JSON.stringify({ courseSlug: course.slug, currency: 'USD' }),
      }),
    )

    expect(res.status).toBe(200)
    const body = (await res.json()) as { checkoutUrl?: string; orderReference?: string; checkoutAvailable?: boolean }
    expect(body.orderReference).toMatch(/^SEA-/)
    expect(body.checkoutUrl).toContain('https://pay.hyp.co.il/p/')
    expect(body.checkoutAvailable).toBe(true)
  })

  it('marks payment failed when SIGN fails and leaves order unpaid', async () => {
    enableHypTestEnv()
    const course = await createCommerceReadyCourse()
    const { student } = await createActiveStudent('sign-fail')
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `sign-fail-${Date.now()}`,
    })
    const badFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => 'CCode=1',
    } as Response)

    await expect(
      attachHostedCheckoutToOrder(payload, student, checkout, { hypFetch: badFetch }),
    ).rejects.toMatchObject({ code: expect.stringMatching(/hyp_sign_failed/i) })

    const order = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    expect(order.docs[0]?.paymentStatus).toBe('unpaid')

    const payments = await payload.find({
      collection: PAYMENTS_COLLECTION,
      where: { order: { equals: order.docs[0]!.id } },
      overrideAccess: true,
    })
    expect(payments.docs[0]?.status).toBe('failed')
  })

  it('does not duplicate payments on idempotent checkout replay', async () => {
    enableHypTestEnv()
    const course = await createCommerceReadyCourse()
    const { student } = await createActiveStudent('idem-pay')
    const key = `idem-pay-${Date.now()}`
    const fetchFn = mockHypSignFetch()

    const first = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: key,
    })
    await attachHostedCheckoutToOrder(payload, student, first, { hypFetch: fetchFn })

    const second = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: key,
    })
    await attachHostedCheckoutToOrder(payload, student, second, { hypFetch: fetchFn })

    const order = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: first.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    const payments = await payload.find({
      collection: PAYMENTS_COLLECTION,
      where: {
        and: [
          { order: { equals: order.docs[0]!.id } },
          { status: { equals: 'initiated' } },
        ],
      },
      overrideAccess: true,
    })
    expect(payments.totalDocs).toBe(1)
    expect(second.orderReference).toBe(first.orderReference)
  })

  it('rejects client price tampering on checkout route', async () => {
    enableHypTestEnv()
    const { cookie } = await createActiveStudent('tamper')
    const res = await checkoutPOST(
      new Request('http://localhost:3000/api/academy/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          cookie,
          'Content-Type': 'application/json',
          'Idempotency-Key': `tamper-${Date.now()}`,
          origin: process.env.FRONTEND_URL ?? 'http://localhost:3000',
        },
        body: JSON.stringify({ courseSlug: 'bachata-lady-style', currency: 'USD', totalMinor: 1 }),
      }),
    )
    expect(res.status).toBe(400)
    const body = (await res.json()) as { code?: string }
    expect(body.code).toBe('price_tampering')
  })

  it('confirm return: VERIFY paid settles payment and fulfills enrollment', async () => {
    enableHypTestEnv()
    const course = await createCommerceReadyCourse()
    const { student } = await createActiveStudent('verify-paid')
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `verify-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: mockHypSignFetch(),
    })

    const raw = `Id=hyp-txn-${Date.now()}&CCode=0&Amount=110&Coin=2&Order=${checkout.orderReference}&Sign=fakesign`
    const verifyMock = vi.fn().mockResolvedValue({
      verified: true,
      outcome: 'paid' as const,
      ccode: '0',
      raw: 'CCode=0',
    })

    const result = await confirmHypPaymentReturn(payload, raw, {
      verifyHypRedirect: verifyMock,
    })
    expect(result.paid).toBe(true)

    const order = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    expect(order.docs[0]?.paymentStatus).toBe('paid')
    expect(order.docs[0]?.fulfillmentStatus).toBe('fulfilled')

    const enrollments = await payload.count({
      collection: ENROLLMENTS_COLLECTION,
      where: {
        and: [
          { student: { equals: student.id } },
          { source: { equals: 'purchase' } },
        ],
      },
      overrideAccess: true,
    })
    expect(enrollments.totalDocs).toBe(1)
  })

  it('does not mark order failed when VERIFY returns needs_review (non-zero CCode)', async () => {
    enableHypTestEnv()
    const course = await createCommerceReadyCourse()
    const { student } = await createActiveStudent('fake-ccode')
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `fake-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: mockHypSignFetch(),
    })

    const raw = `Id=hyp-fake-${Date.now()}&CCode=0&Amount=110&Coin=2&Order=${checkout.orderReference}`
    const result = await confirmHypPaymentReturn(payload, raw, {
      verifyHypRedirect: vi.fn().mockResolvedValue({
        verified: false,
        outcome: 'needs_review',
        ccode: '1',
        raw: 'CCode=1',
      }),
    })
    expect(result.paid).toBe(false)
    expect(result.declined).toBe(false)
    expect(result.pending).toBe(true)

    const order = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    expect(order.docs[0]?.paymentStatus).toBe('processing')
  })

  it('sets processing on VERIFY unavailable (no paid)', async () => {
    enableHypTestEnv()
    const course = await createCommerceReadyCourse()
    const { student } = await createActiveStudent('unavail')
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `unavail-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: mockHypSignFetch(),
    })

    const raw = `Id=hyp-pend-${Date.now()}&CCode=0&Amount=110&Coin=2&Order=${checkout.orderReference}`
    const result = await confirmHypPaymentReturn(payload, raw, {
      verifyHypRedirect: vi.fn().mockResolvedValue({
        verified: false,
        outcome: 'unavailable',
        ccode: null,
        raw: '',
      }),
    })
    expect(result.pending).toBe(true)
    expect(result.paid).toBe(false)

    const order = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    expect(order.docs[0]?.paymentStatus).toBe('processing')
  })

  it('VERIFY CCode=200 is pending verification, not declined/failed payment', async () => {
    enableHypTestEnv()
    const course = await createCommerceReadyCourse()
    const { student } = await createActiveStudent('verify-200')
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `v200-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: mockHypSignFetch(),
    })

    const raw = `Id=hyp-200-${Date.now()}&CCode=0&Amount=110&Coin=2&Order=${checkout.orderReference}`
    const result = await confirmHypPaymentReturn(payload, raw, {
      verifyHypRedirect: vi.fn().mockResolvedValue({
        verified: false,
        outcome: 'needs_review',
        ccode: '200',
        raw: 'CCode=200',
      }),
    })
    expect(result.paid).toBe(false)
    expect(result.declined).toBe(false)
    expect(result.pending).toBe(true)
    expect(result.code).toBe('HYP_VERIFY_NEEDS_REVIEW')

    const order = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    expect(order.docs[0]?.paymentStatus).not.toBe('failed')
    expect(order.docs[0]?.paymentStatus).toBe('processing')

    const pays = await payload.find({
      collection: PAYMENTS_COLLECTION,
      where: { order: { equals: order.docs[0]!.id } },
      limit: 1,
      overrideAccess: true,
    })
    expect(pays.docs[0]?.verificationStatus).not.toBe('failed')
    expect(pays.docs[0]?.status).toBe('initiated')
  })

  it('rejects invalid amount format (M3)', async () => {
    enableHypTestEnv()
    const course = await createCommerceReadyCourse()
    const { student } = await createActiveStudent('invamt')
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `invamt-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: mockHypSignFetch(),
    })

    const raw = `Id=hyp-inv-${Date.now()}&CCode=0&Amount=not-a-number&Coin=2&Order=${checkout.orderReference}`
    const result = await confirmHypPaymentReturn(payload, raw, {
      verifyHypRedirect: vi.fn().mockResolvedValue({
        verified: true,
        outcome: 'paid',
        ccode: '0',
        raw: 'CCode=0',
      }),
    })
    expect(result.invalid).toBe(false)
    expect(result.pending).toBe(true)
    expect(result.code).toBe('INVALID_AMOUNT')
  })

  it('rejects conflicting Order and Fild1 when both are Seham public refs (L1)', async () => {
    enableHypTestEnv()
    const course = await createCommerceReadyCourse()
    const { student } = await createActiveStudent('fild1')
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `fild1-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: mockHypSignFetch(),
    })

    const otherSeamRef = 'SEA-20261226-AABBCCDDEE'
    const raw = `Id=hyp-f1-${Date.now()}&Amount=110&Coin=2&Order=${checkout.orderReference}&Fild1=${otherSeamRef}`
    const result = await confirmHypPaymentReturn(payload, raw, {
      verifyHypRedirect: vi.fn().mockResolvedValue({
        verified: true,
        outcome: 'paid',
        ccode: '0',
        raw: 'CCode=0',
      }),
    })
    expect(result.invalid).toBe(true)
    expect(result.code).toBe('ORDER_REFERENCE_MISMATCH')
  })

  it('ILS production shape (Currency=1): settles once with enrollment and purchase email outbox', async () => {
    enableHypTestEnv()
    const created = await payload.create({
      collection: COURSES_COLLECTION,
      data: {
        slug: `hyp-ils-${Date.now()}`,
        title: 'Hyp ILS course',
        status: 'published',
        visibility: 'public',
        purchasable: true,
        pricing: [{ currency: 'ILS', amountMinor: 335, enabled: true, acceptedForPayment: true }],
        accessDuration: { kind: 'calendar_months', value: 12 },
      },
      locale: 'en',
      overrideAccess: true,
      user: staffUser,
    })
    const course = (await payload.update({
      collection: COURSES_COLLECTION,
      id: created.id,
      data: { commercialReady: true, purchasable: true },
      locale: 'en',
      overrideAccess: true,
      user: staffUser,
      context: { preserveCommercialReady: true },
    })) as Course

    const { student } = await createActiveStudent('ils-cur1')
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'ILS',
      idempotencyKey: `ils-cur1-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: mockHypSignFetch('action=pay&signature=abc&Amount=3.35'),
    })

    const txn = `537${String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0')}`
    const hypInternalOrder = '80729999'
    const raw = `Id=${txn}&CCode=0&Amount=3.35&Currency=1&Coin=1&Order=${hypInternalOrder}&Fild1=${checkout.orderReference}`
    const verifyMock = vi.fn().mockResolvedValue({
      verified: true,
      outcome: 'paid' as const,
      ccode: '0',
      raw: 'CCode=0',
    })
    const paid = await confirmHypPaymentReturn(payload, raw, { verifyHypRedirect: verifyMock })
    expect(paid.paid).toBe(true)
    expect(paid.code).toBe('PAID_CONFIRMED')

    const again = await confirmHypPaymentReturn(payload, raw, { verifyHypRedirect: verifyMock })
    expect(again.paid).toBe(true)
    expect(again.code).toBe('ALREADY_PAID')

    const enrollments = await payload.count({
      collection: ENROLLMENTS_COLLECTION,
      where: {
        and: [
          { student: { equals: student.id } },
          { course: { equals: course.id } },
          { source: { equals: 'purchase' } },
        ],
      },
      overrideAccess: true,
    })
    expect(enrollments.totalDocs).toBe(1)

    const orderAfter = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    const invoices = await payload.find({
      collection: COMMERCE_INVOICES_COLLECTION,
      where: { order: { equals: orderAfter.docs[0]?.id } },
      limit: 5,
      overrideAccess: true,
    })
    expect(invoices.totalDocs).toBeGreaterThan(0)

    const outbox = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: {
        or: [
          { eventReference: { equals: `payment_confirmation:${checkout.orderReference}` } },
          { eventReference: { equals: `course_access_granted:${checkout.orderReference}` } },
        ],
      },
      limit: 10,
      overrideAccess: true,
    })
    expect(outbox.totalDocs).toBeGreaterThan(0)
  })

  it('settles when redirect Currency is Hyp coin id (Currency=2 → USD)', async () => {
    enableHypTestEnv()
    const course = await createCommerceReadyCourse()
    const { student } = await createActiveStudent('hyp-cur1')
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `hyp-cur1-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: mockHypSignFetch(),
    })

    const txn = `hyp-cur1-${Date.now()}`
    const raw = `Id=${txn}&CCode=0&Amount=110&Currency=2&Coin=2&Order=${checkout.orderReference}&Fild1=${checkout.orderReference}`
    const result = await confirmHypPaymentReturn(payload, raw, {
      verifyHypRedirect: vi.fn().mockResolvedValue({
        verified: true,
        outcome: 'paid' as const,
        ccode: '0',
        raw: 'CCode=0',
      }),
    })
    expect(result.paid).toBe(true)
    expect(result.code).toBe('PAID_CONFIRMED')
  })

  it('settles when Hyp Order is internal id and Fild1 is the Seham reference (VERIFY required)', async () => {
    enableHypTestEnv()
    const course = await createCommerceReadyCourse()
    const { student } = await createActiveStudent('hyp-order-id')
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `hyp-order-id-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: mockHypSignFetch(),
    })

    const hypInternalOrder = '80729142'
    const txn = `hyp-int-order-${Date.now()}`
    const raw = `Id=${txn}&CCode=0&Amount=110&Coin=2&Order=${hypInternalOrder}&Fild1=${checkout.orderReference}&Sign=fakesign`
    const verifyOk = vi.fn().mockResolvedValue({
      verified: true,
      outcome: 'paid' as const,
      ccode: '0',
      raw: 'CCode=0',
    })
    const result = await confirmHypPaymentReturn(payload, raw, { verifyHypRedirect: verifyOk })
    expect(verifyOk).toHaveBeenCalledWith(raw, undefined)
    expect(result.paid).toBe(true)
    expect(result.code).toBe('PAID_CONFIRMED')
    expect(result.orderReference).toBe(checkout.orderReference)
  })

  it('rejects tampered amount on Hyp Order + Fild1 return shape after VERIFY paid', async () => {
    enableHypTestEnv()
    const course = await createCommerceReadyCourse()
    const { student } = await createActiveStudent('tamper-fild1')
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `tamper-fild1-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: mockHypSignFetch(),
    })

    const raw = `Id=hyp-tamper-${Date.now()}&CCode=0&Amount=1&Coin=2&Order=99123456&Fild1=${checkout.orderReference}&Sign=fakesign`
    const result = await confirmHypPaymentReturn(payload, raw, {
      verifyHypRedirect: vi.fn().mockResolvedValue({
        verified: true,
        outcome: 'paid',
        ccode: '0',
        raw: 'CCode=0',
      }),
    })
    expect(result.paid).toBe(false)
    expect(result.pending).toBe(true)
    expect(result.invalid).toBe(false)
    expect(result.code).toBe('AMOUNT_MISMATCH')
  })

  it('does not settle Hyp Order + Fild1 return when VERIFY fails (forged redirect)', async () => {
    enableHypTestEnv()
    const course = await createCommerceReadyCourse()
    const { student } = await createActiveStudent('forge-verify')
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `forge-verify-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: mockHypSignFetch(),
    })

    const raw = `Id=hyp-forge-${Date.now()}&CCode=0&Amount=110&Coin=2&Order=99123456&Fild1=${checkout.orderReference}&Sign=bad`
    const result = await confirmHypPaymentReturn(payload, raw, {
      verifyHypRedirect: vi.fn().mockResolvedValue({
        verified: false,
        outcome: 'needs_review',
        ccode: '1',
        raw: 'CCode=1',
      }),
    })
    expect(result.paid).toBe(false)
    expect(result.declined).toBe(false)
    expect(result.pending).toBe(true)
    const order = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    expect(order.docs[0]?.paymentStatus).not.toBe('failed')
  })

  it('rejects amount mismatch after VERIFY paid', async () => {
    enableHypTestEnv()
    const course = await createCommerceReadyCourse()
    const { student } = await createActiveStudent('amt')
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `amt-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: mockHypSignFetch(),
    })

    const raw = `Id=hyp-amt-${Date.now()}&CCode=0&Amount=1&Coin=2&Order=${checkout.orderReference}`
    const result = await confirmHypPaymentReturn(payload, raw, {
      verifyHypRedirect: vi.fn().mockResolvedValue({
        verified: true,
        outcome: 'paid',
        ccode: '0',
        raw: 'CCode=0',
      }),
    })
    expect(result.pending).toBe(true)
    expect(result.invalid).toBe(false)
    expect(result.code).toBe('AMOUNT_MISMATCH')
  })

  it('duplicate return is idempotent for same transaction id', async () => {
    enableHypTestEnv()
    const course = await createCommerceReadyCourse()
    const { student } = await createActiveStudent('dup')
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `dup-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: mockHypSignFetch(),
    })

    const txn = `hyp-dup-${Date.now()}`
    const raw = `Id=${txn}&CCode=0&Amount=110&Coin=2&Order=${checkout.orderReference}`
    const verifyOk = vi.fn().mockResolvedValue({
      verified: true,
      outcome: 'paid' as const,
      ccode: '0',
      raw: 'CCode=0',
    })

    const first = await confirmHypPaymentReturn(payload, raw, { verifyHypRedirect: verifyOk })
    expect(first.paid).toBe(true)

    const second = await confirmHypPaymentReturn(payload, raw, { verifyHypRedirect: verifyOk })
    expect(second.paid).toBe(true)
    expect(second.alreadyConfirmed).toBe(true)

    const payments = await payload.find({
      collection: PAYMENTS_COLLECTION,
      where: { providerTransactionReference: { equals: txn } },
      overrideAccess: true,
    })
    expect(payments.totalDocs).toBe(1)
  })

  it('return route redirects to frontend without exposing secrets', async () => {
    enableHypTestEnv()
    const course = await createCommerceReadyCourse()
    const { student } = await createActiveStudent('route')
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `route-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: mockHypSignFetch(),
    })

    const txn = `hyp-route-${Date.now()}`
    const url = `http://localhost:3000/api/academy/v1/payment/hyp/return?Id=${txn}&CCode=0&Amount=110&Coin=2&Order=${checkout.orderReference}&KEY=secret&PassP=secret`

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => 'CCode=0',
      } as Response),
    )

    const res = await hypReturnGET(
      new Request(url, {
        headers: { Cookie: 'seham_checkout_return_locale=en' },
      }),
    )
    expect(res.status).toBe(302)
    const location = res.headers.get('Location') ?? ''
    expect(location).toContain('/en/checkout.html')
    expect(location).toContain('payment=success')
    expect(location).not.toContain('secret')
  })

  it('student cannot create verified payment via Local API', async () => {
    await expect(
      payload.create({
        collection: PAYMENTS_COLLECTION,
        data: {
          order: 1,
          provider: 'hyp',
          currency: 'USD',
          amountMinor: 100,
          status: 'succeeded',
          verificationStatus: 'verified',
        },
        overrideAccess: false,
        user: { id: 999_999, collection: 'students', email: 'x@test' } as never,
      }),
    ).rejects.toThrow()
  })
})

async function loadOrderId(payload: Payload, orderReference: string): Promise<number> {
  const rows = await payload.find({
    collection: ORDERS_COLLECTION,
    where: { orderReference: { equals: orderReference } },
    limit: 1,
    overrideAccess: true,
  })
  return rows.docs[0]!.id
}
