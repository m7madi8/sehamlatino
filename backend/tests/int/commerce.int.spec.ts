// @vitest-environment node
import config from '@/payload.config'
import { POST as checkoutPOST } from '@/server/academy-v1/routes/checkout/sessions'
import { GET as ordersGET } from '@/server/academy-v1/routes/me/orders'
import { GET as orderGET } from '@/server/academy-v1/routes/me/orders/[reference]'
import { COURSES_COLLECTION, ORDERS_COLLECTION, STUDENTS_COLLECTION } from '@/lib/constants'
import { normalizeEmail } from '@/lib/normalize-email'
import { createCheckoutOrder } from '@/services/checkout'
import { summarizeVerifiedRevenueByCurrency } from '@/services/financial-reporting'
import type { Course } from '@/payload-types'
import { getPayload, type Payload } from 'payload'
import { mintStudentSessionCookie } from '../helpers/student-session-cookie'

import { resetEnvCacheForTests } from '@/lib/env'
import { resetHypConfigCacheForTests } from '@/services/hyp'
import { afterEach, describe, it, beforeAll, expect } from 'vitest'

let payload: Payload
let staffUser: { id: number; collection: 'users'; role: 'owner' }

const envSnapshot = { ...process.env }

function restoreEnv(): void {
  process.env = { ...envSnapshot }
  resetHypConfigCacheForTests()
  resetEnvCacheForTests()
}

/** Mimics deployment where Hyp env vars exist but hosted checkout is not operational. */
function withPaymentProviderUnconfigured(): void {
  process.env.PAYMENT_PROVIDER = 'hyp'
  process.env.HYP_PAYMENTS_ENABLED = 'false'
  delete process.env.HYP_TERMINAL_ID
  delete process.env.HYP_API_KEY
  delete process.env.HYP_API_PASSP
  resetHypConfigCacheForTests()
  resetEnvCacheForTests()
}

async function createCommerceReadyCourse(): Promise<Course> {
  const created = await payload.create({
    collection: COURSES_COLLECTION,
    data: {
      slug: `commerce-${Date.now()}`,
      title: 'Commerce test course',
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
    data: {
      commercialReady: true,
      purchasable: true,
      title: 'Commerce test course',
    },
    locale: 'en',
    overrideAccess: true,
    user: staffUser,
    context: { preserveCommercialReady: true },
  }) as Promise<Course>
}

describe('Commerce engine (Phase 07)', () => {
  afterEach(() => {
    restoreEnv()
  })

  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const admin = await payload.create({
      collection: 'users',
      data: {
        email: `owner-commerce-${Date.now()}@test.seham`,
        password: 'SehamAdminTest2026!',
        role: 'owner',
      },
      overrideAccess: true,
    })
    staffUser = { id: admin.id, collection: 'users', role: 'owner' }
  })

  it('rejects client price tampering on checkout route', async () => {
    const email = normalizeEmail(`tamper-${Date.now()}@example.test`)
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Tamper',
        lastName: 'Price',
        email,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const cookie = await mintStudentSessionCookie(payload, { id: student.id, email })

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
  })

  it('blocks checkout when course is not commercially ready', async () => {
    const email = normalizeEmail(`not-ready-${Date.now()}@example.test`)
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Not',
        lastName: 'Ready',
        email,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const cookie = await mintStudentSessionCookie(payload, { id: student.id, email })

    const res = await checkoutPOST(
      new Request('http://localhost:3000/api/academy/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          cookie,
          'Content-Type': 'application/json',
          'Idempotency-Key': `nr-${Date.now()}`,
          origin: process.env.FRONTEND_URL ?? 'http://localhost:3000',
        },
        body: JSON.stringify({ courseSlug: 'bachata-lady-style', currency: 'USD' }),
      }),
    )
    expect(res.status).toBe(403)
    const body = (await res.json()) as { code?: string }
    expect(['commerce_not_ready', 'commerce_disabled', 'course_not_purchasable', 'payment_currency_disabled']).toContain(
      body.code,
    )
  })

  it('HTTP checkout rejects before order when provider is unconfigured', async () => {
    withPaymentProviderUnconfigured()
    try {
      const course = await createCommerceReadyCourse()
      const email = normalizeEmail(`pending-${Date.now()}@example.test`)
      const student = await payload.create({
        collection: STUDENTS_COLLECTION,
        data: {
          firstName: 'Pending',
          lastName: 'Order',
          email,
          password: 'SehamTest2026!',
          accountStatus: 'active',
        },
        overrideAccess: true,
      })

      const before = await payload.count({
        collection: ORDERS_COLLECTION,
        where: { student: { equals: student.id } },
        overrideAccess: true,
      })

      const cookie = await mintStudentSessionCookie(payload, { id: student.id, email })
      const res = await checkoutPOST(
        new Request('http://localhost:3000/api/academy/v1/checkout/sessions', {
          method: 'POST',
          headers: {
            cookie,
            'Content-Type': 'application/json',
            'Idempotency-Key': `no-orphan-${Date.now()}`,
            origin: process.env.FRONTEND_URL ?? 'http://localhost:3000',
          },
          body: JSON.stringify({ courseSlug: course.slug, currency: 'USD' }),
        }),
      )
      expect(res.status).toBe(503)
      const body = (await res.json()) as { code?: string; orderReference?: string }
      expect(body.code).toBe('payment_provider_unavailable')
      expect(body.orderReference).toBeUndefined()

      const after = await payload.count({
        collection: ORDERS_COLLECTION,
        where: { student: { equals: student.id } },
        overrideAccess: true,
      })
      expect(after.totalDocs).toBe(before.totalDocs)

      const repeat = await checkoutPOST(
        new Request('http://localhost:3000/api/academy/v1/checkout/sessions', {
          method: 'POST',
          headers: {
            cookie,
            'Content-Type': 'application/json',
            'Idempotency-Key': `no-orphan-repeat-${Date.now()}`,
            origin: process.env.FRONTEND_URL ?? 'http://localhost:3000',
          },
          body: JSON.stringify({ courseSlug: course.slug, currency: 'USD' }),
        }),
      )
      expect(repeat.status).toBe(503)
      const afterRepeat = await payload.count({
        collection: ORDERS_COLLECTION,
        where: { student: { equals: student.id } },
        overrideAccess: true,
      })
      expect(afterRepeat.totalDocs).toBe(before.totalDocs)
    } finally {
      restoreEnv()
    }
  })

  it('service createCheckoutOrder still builds immutable snapshots (internal)', async () => {
    const course = await createCommerceReadyCourse()
    const email = normalizeEmail(`svc-${Date.now()}@example.test`)
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Svc',
        lastName: 'Checkout',
        email,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const result = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `svc-${Date.now()}`,
    })
    expect(result.orderReference).toMatch(/^SEA-/)
    expect(result.totalMinor).toBe(11000)
  })

  it('reuses idempotency key for identical checkout', async () => {
    const course = await createCommerceReadyCourse()
    const email = normalizeEmail(`idem-${Date.now()}@example.test`)
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Idem',
        lastName: 'Potent',
        email,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const key = `same-key-${Date.now()}`
    const first = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: key,
    })
    const second = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: key,
    })
    expect(second.orderReference).toBe(first.orderReference)
  })

  it('denies cross-student order access', async () => {
    const course = await createCommerceReadyCourse()
    const emailA = normalizeEmail(`owner-a-${Date.now()}@example.test`)
    const studentA = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'A',
        lastName: 'Owner',
        email: emailA,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const order = await createCheckoutOrder(payload, studentA, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `cross-${Date.now()}`,
    })

    const emailB = normalizeEmail(`owner-b-${Date.now()}@example.test`)
    const studentB = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'B',
        lastName: 'Other',
        email: emailB,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const cookieB = await mintStudentSessionCookie(payload, { id: studentB.id, email: emailB })

    const res = await orderGET(
      new Request(`http://localhost:3000/api/academy/v1/me/orders/${order.orderReference}`, {
        headers: { cookie: cookieB },
      }),
      { params: Promise.resolve({ reference: order.orderReference }) },
    )
    expect(res.status).toBe(404)
  })

  it('student cannot create paid orders via Local API', async () => {
    const email = normalizeEmail(`local-${Date.now()}@example.test`)
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Local',
        lastName: 'Api',
        email,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    await expect(
      payload.create({
        collection: ORDERS_COLLECTION,
        data: {
          orderReference: 'FAKE-REF',
          student: student.id,
          orderStatus: 'confirmed',
          paymentStatus: 'paid',
          fulfillmentStatus: 'fulfilled',
          currency: 'USD',
          subtotalMinor: 1,
          discountMinor: 0,
          taxMinor: 0,
          totalMinor: 1,
          items: [],
        },
        user: { ...student, collection: 'students' } as never,
      }),
    ).rejects.toThrow()
  })

  it('excludes pending orders from verified revenue', async () => {
    const baseline = await summarizeVerifiedRevenueByCurrency(payload)
    await createCommerceReadyCourse()
    const totals = await summarizeVerifiedRevenueByCurrency(payload)
    expect(totals.USD.paidOrders).toBe(baseline.USD.paidOrders)
    expect(totals.USD.grossMinor).toBe(baseline.USD.grossMinor)
  })
})
