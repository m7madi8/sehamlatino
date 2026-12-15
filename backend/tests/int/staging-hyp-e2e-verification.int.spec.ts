// @vitest-environment node
/**
 * Phase 2A.4 — staging E2E verification (automated subset).
 * Does not invoke real Hyp charges; uses DB + mocked VERIFY where needed.
 */
import config from '@/payload.config'
import { GET as orderGET } from '@/app/api/academy/v1/me/orders/[reference]/route'
import { GET as hypReturnGET } from '@/app/api/academy/v1/payment/hyp/return/route'
import {
  COURSES_COLLECTION,
  ENROLLMENTS_COLLECTION,
  ORDERS_COLLECTION,
  PAYMENTS_COLLECTION,
  STUDENTS_COLLECTION,
} from '@/lib/constants'
import {
  checkoutPagePath,
  formatCheckoutReturnLocaleCookie,
  parseCheckoutReturnLocale,
  readCheckoutReturnLocaleFromCookie,
} from '@/lib/checkout-return-locale'
import { normalizeEmail } from '@/lib/normalize-email'
import { resolveStudentOrderPaymentState } from '@/lib/student-order-payment-state'
import { attachHostedCheckoutToOrder } from '@/services/checkout-hosted-payment'
import { createCheckoutOrder } from '@/services/checkout'
import { confirmHypPaymentReturn } from '@/services/hyp-return-confirmation'
import { resetEnvCacheForTests } from '@/lib/env'
import { resetHypConfigCacheForTests } from '@/services/hyp'
import { getEnv } from '@/lib/env'
import type { Course } from '@/payload-types'
import { getPayload, type Payload } from 'payload'
import { mintStudentSessionCookie } from '../helpers/student-session-cookie'

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

let payload: Payload
let staffUser: { id: number; collection: 'users'; role: 'owner' }
const envSnapshot = { ...process.env }

function enableHypTestEnv() {
  process.env.PAYMENT_PROVIDER = 'hyp'
  process.env.APP_ENV = 'test'
  process.env.FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000'
  process.env.SERVER_URL = process.env.SERVER_URL || 'http://localhost:3000'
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

describe('Phase 2A.4 staging Hyp E2E verification', { timeout: 120_000 }, () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const users = await payload.find({ collection: 'users', limit: 1, overrideAccess: true })
    const u = users.docs[0]
    if (!u) throw new Error('No staff user')
    staffUser = { id: u.id, collection: 'users', role: (u.role as 'owner') ?? 'owner' }
  })

  afterEach(() => {
    restoreEnv()
    vi.restoreAllMocks()
  })

  async function commerceCourse(): Promise<Course> {
    const created = await payload.create({
      collection: COURSES_COLLECTION,
      data: {
        slug: `stg-${Date.now()}`,
        title: 'Staging verify course',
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
      data: { commercialReady: true, purchasable: true, title: 'Staging verify course' },
      overrideAccess: true,
      user: staffUser,
      context: { preserveCommercialReady: true },
    }) as Promise<Course>
  }

  it('paymentSettled is false when order paid without verified payment (API contract)', async () => {
    enableHypTestEnv()
    const course = await commerceCourse()
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Stg',
        lastName: 'PaidOnly',
        email: normalizeEmail(`stg-paid-${Date.now()}@example.test`),
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `stg-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => 'action=pay&signature=x&Amount=110',
      } as Response),
    })
    const orderRow = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    const orderId = orderRow.docs[0]!.id
    await payload.update({
      collection: ORDERS_COLLECTION,
      id: orderId,
      data: { paymentStatus: 'paid', orderStatus: 'confirmed' },
      overrideAccess: true,
      context: { commerceSystem: true },
    })
    const reloaded = await payload.findByID({
      collection: ORDERS_COLLECTION,
      id: orderId,
      overrideAccess: true,
    })

    const orderDoc = reloaded
    expect(orderDoc.paymentStatus).toBe('paid')
    const state = await resolveStudentOrderPaymentState(payload, orderDoc)
    expect(state.paymentSettled).toBe(false)

    const cookie = await mintStudentSessionCookie(payload, { id: student.id, email: student.email })
    const res = await orderGET(
      new Request(`http://localhost/api/academy/v1/me/orders/${checkout.orderReference}`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ reference: checkout.orderReference }) },
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as { order: { paymentSettled: boolean } }
    expect(body.order.paymentSettled).toBe(false)
  }, 90_000)

  it('paymentSettled is false when payment verified but order still unpaid', async () => {
    enableHypTestEnv()
    const course = await commerceCourse()
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Stg',
        lastName: 'VerOnly',
        email: normalizeEmail(`stg-ver-${Date.now()}@example.test`),
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `stg2-${Date.now()}`,
    })
    const hosted = await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => 'action=pay&signature=x&Amount=110',
      } as Response),
    })
    await payload.update({
      collection: PAYMENTS_COLLECTION,
      id: hosted.paymentId,
      data: {
        status: 'succeeded',
        verificationStatus: 'verified',
        verifiedAt: new Date().toISOString(),
      },
      overrideAccess: true,
      context: { commerceSystem: true },
    })

    const order = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    const state = await resolveStudentOrderPaymentState(payload, order.docs[0]!)
    expect(state.paymentVerificationStatus).toBe('verified')
    expect(state.paymentSettled).toBe(false)
  })

  it('return redirect uses FRONTEND_URL + fixed checkout path only (no open redirect)', () => {
    const frontend = getEnv().FRONTEND_URL.replace(/\/+$/, '')
    for (const locale of ['ar', 'en'] as const) {
      const cookie = formatCheckoutReturnLocaleCookie(locale, { APP_ENV: 'test' })
      const read = readCheckoutReturnLocaleFromCookie(cookie)
      const path = checkoutPagePath(read)
      expect(path).toMatch(/^\/(en\/)?checkout\.html$/)
      expect(`${frontend}${path}`).not.toContain('evil')
    }
    expect(parseCheckoutReturnLocale('https://evil.example')).toBe('ar')
  })

  it('checkout session response cookie is HttpOnly (format contract)', () => {
    const setCookie = formatCheckoutReturnLocaleCookie('en', { APP_ENV: 'production', NODE_ENV: 'production' })
    expect(setCookie.toLowerCase()).toContain('httponly')
    expect(setCookie).toContain('Secure')
    expect(setCookie).toContain('seham_checkout_return_locale=en')
  })

  it('full chain: VERIFY return then GET order shows paymentSettled and purchase enrollment', async () => {
    enableHypTestEnv()
    const course = await commerceCourse()
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Chain',
        lastName: 'E2E',
        email: normalizeEmail(`stg-chain-${Date.now()}@example.test`),
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `chain-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => 'action=pay&signature=x&Amount=110',
      } as Response),
    })

    const txn = `stg-txn-${Date.now()}`
    const raw = `Id=${txn}&Amount=110&Coin=2&Order=${checkout.orderReference}`
    await confirmHypPaymentReturn(payload, raw, {
      verifyHypRedirect: vi.fn().mockResolvedValue({
        verified: true,
        outcome: 'paid',
        ccode: '0',
        raw: 'CCode=0',
      }),
    })

    const cookie = await mintStudentSessionCookie(payload, { id: student.id, email: student.email })
    const orderRes = await orderGET(
      new Request(`http://localhost/api/academy/v1/me/orders/${checkout.orderReference}`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ reference: checkout.orderReference }) },
    )
    const { order } = (await orderRes.json()) as {
      order: { paymentSettled: boolean; paymentVerificationStatus: string }
    }
    expect(order.paymentSettled).toBe(true)
    expect(order.paymentVerificationStatus).toBe('verified')

    const enrollments = await payload.find({
      collection: ENROLLMENTS_COLLECTION,
      where: {
        and: [{ student: { equals: student.id } }, { source: { equals: 'purchase' } }],
      },
      overrideAccess: true,
    })
    expect(enrollments.totalDocs).toBe(1)
    const enrCourse = enrollments.docs[0]?.course
    const enrCourseId = typeof enrCourse === 'object' ? enrCourse?.id : enrCourse
    expect(enrCourseId).toBe(course.id)

    const returnRes = await hypReturnGET(
      new Request(
        `http://localhost/api/academy/v1/payment/hyp/return?Id=${txn}&Amount=110&Coin=2&Order=${checkout.orderReference}`,
        { headers: { Cookie: 'seham_checkout_return_locale=en' } },
      ),
    )
    expect(returnRes.status).toBe(302)
    const loc = returnRes.headers.get('Location') ?? ''
    expect(loc).toContain('/en/checkout.html')
    expect(loc).toContain('payment=success')
    expect(loc).not.toMatch(/api[_-]?key|passp|secret/i)
  })
})