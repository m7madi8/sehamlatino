// @vitest-environment node
import config from '@/payload.config'
import { GET as libraryGET } from '@/app/api/academy/v1/me/library/route'
import { GET as playbackGET } from '@/app/api/academy/v1/me/lessons/[id]/playback/route'
import {
  COURSES_COLLECTION,
  ENROLLMENTS_COLLECTION,
  LESSONS_COLLECTION,
  NOTIFICATION_OUTBOX_COLLECTION,
  ORDERS_COLLECTION,
  PAYMENTS_COLLECTION,
  STUDENTS_COLLECTION,
} from '@/lib/constants'
import { normalizeEmail } from '@/lib/normalize-email'
import { createCheckoutOrder } from '@/services/checkout'
import { attachHostedCheckoutToOrder } from '@/services/checkout-hosted-payment'
import {
  applyVerifiedPaymentSettlement,
  recordExpiredOrderGatewayPayment,
} from '@/services/commerce-payment-settlement'
import { ensureCommercePurchaseEmails } from '@/services/commerce-order-notifications'
import {
  fulfillCommerceOrderAfterSettlement,
  purchaseEnrollmentSourceReference,
  retryCommerceOrderFulfillment,
} from '@/services/commerce-order-fulfillment'
import { confirmHypPaymentReturn } from '@/services/hyp-return-confirmation'
import { resetEnvCacheForTests } from '@/lib/env'
import { resetHypConfigCacheForTests } from '@/services/hyp'
import type { Course, Student } from '@/payload-types'
import { getPayload, type Payload } from 'payload'
import { mintStudentSessionCookie } from '../helpers/student-session-cookie'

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

describe('Commerce order fulfillment (Phase 2B)', { timeout: 120_000 }, () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const admin = await payload.create({
      collection: 'users',
      data: {
        email: `owner-fulfill-${Date.now()}@test.seham`,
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

  async function createCommerceReadyCourse(suffix: string): Promise<Course> {
    const created = await payload.create({
      collection: COURSES_COLLECTION,
      data: {
        slug: `fulfill-${suffix}-${Date.now()}`,
        title: `Fulfill ${suffix}`,
        status: 'published',
        visibility: 'public',
        purchasable: true,
        pricing: [{ currency: 'USD', amountMinor: 11000, enabled: true, acceptedForPayment: true }],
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

  async function createStudent(label: string) {
    return payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Fulfill',
        lastName: label,
        email: normalizeEmail(`fulfill-${label}-${Date.now()}@example.test`),
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
  }

  async function commerceOutboxForOrder(orderReference: string) {
    return payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: {
        or: [
          { eventReference: { equals: `order_confirmation:${orderReference}` } },
          { eventReference: { equals: `course_access_granted:${orderReference}` } },
          { eventReference: { equals: `payment_confirmation:${orderReference}` } },
          { eventReference: { equals: `invoice_email:${orderReference}` } },
        ],
      },
      limit: 10,
      overrideAccess: true,
    })
  }

  async function settledCheckout(
    student: Student,
    course: Course,
    options?: { checkoutLocale?: 'ar' | 'en' },
  ) {
    enableHypTestEnv()
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `ful-${Date.now()}-${Math.random()}`,
      checkoutLocale: options?.checkoutLocale,
    })
    const hosted = await attachHostedCheckoutToOrder(payload, student, checkout, {
      hypFetch: mockSignFetch(),
    })
    const txn = `ful-txn-${Date.now()}-${Math.random()}`
    await applyVerifiedPaymentSettlement({
      orderReference: checkout.orderReference,
      paymentId: hosted.paymentId,
      hypTransactionId: txn,
      amountMinor: 11000,
      currency: 'USD',
    })
    return { checkout, hosted, txn }
  }

  it('creates purchase enrollment after verified settlement', async () => {
    const course = await createCommerceReadyCourse('ok')
    const student = await createStudent('ok')
    const { checkout } = await settledCheckout(student, course)

    const result = await fulfillCommerceOrderAfterSettlement(payload, checkout.orderReference)
    expect(result.outcome).toBe('fulfilled')
    if (result.outcome !== 'fulfilled') throw new Error('expected fulfilled')
    expect(result.enrollmentId).toBeGreaterThan(0)

    const enrollments = await payload.find({
      collection: ENROLLMENTS_COLLECTION,
      where: { sourceReference: { equals: purchaseEnrollmentSourceReference(checkout.orderReference) } },
      overrideAccess: true,
    })
    expect(enrollments.totalDocs).toBe(1)
    expect(enrollments.docs[0]?.source).toBe('purchase')
    const enrollCourse = enrollments.docs[0]?.course
    const enrollCourseId = typeof enrollCourse === 'object' ? enrollCourse?.id : enrollCourse
    expect(enrollCourseId).toBe(course.id)

    const order = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    expect(order.docs[0]?.fulfillmentStatus).toBe('fulfilled')
    expect(order.docs[0]?.paymentStatus).toBe('paid')

    const outbox = await commerceOutboxForOrder(checkout.orderReference)
    expect(outbox.totalDocs).toBe(2)
    const types = outbox.docs.map((d) => d.notificationType).sort()
    expect(types).toEqual(['course_access_granted', 'order_confirmation'])
    const receipt = outbox.docs.find((d) => d.notificationType === 'order_confirmation')
    const summary = receipt?.payloadSummary as {
      invoiceNumber?: string
      invoiceUrl?: string
      amountMinor?: number
      orderReference?: string
    }
    expect(summary?.orderReference).toBe(checkout.orderReference)
    expect(summary?.invoiceNumber).toMatch(/^INV-/)
    expect(summary?.invoiceUrl).toContain('/invoices/')
    expect(summary?.amountMinor).toBe(11000)
    expect(outbox.docs.some((d) => d.notificationType === 'payment_confirmation')).toBe(false)
    expect(outbox.docs.some((d) => d.notificationType === 'invoice_email')).toBe(false)
  })

  it('does not enqueue commerce emails when settlement is missing', async () => {
    enableHypTestEnv()
    const course = await createCommerceReadyCourse('outbox-unsettled')
    const student = await createStudent('outbox-unsettled')
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `outbox-unv-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, student, checkout, { hypFetch: mockSignFetch() })

    await fulfillCommerceOrderAfterSettlement(payload, checkout.orderReference)
    const outbox = await commerceOutboxForOrder(checkout.orderReference)
    expect(outbox.totalDocs).toBe(0)
  })

  it('does not send course access before entitlement is granted', async () => {
    const course = await createCommerceReadyCourse('access-wait')
    const student = await createStudent('access-wait')
    const { checkout } = await settledCheckout(student, course)

    await ensureCommercePurchaseEmails(payload, checkout.orderReference, undefined, {
      accessGranted: false,
    })
    const outbox = await commerceOutboxForOrder(checkout.orderReference)
    expect(outbox.docs.map((d) => d.notificationType)).toEqual(['order_confirmation'])
  })

  it('recreates missing outbox on already_fulfilled retry without duplicates', async () => {
    const course = await createCommerceReadyCourse('outbox-retry')
    const student = await createStudent('outbox-retry')
    const { checkout } = await settledCheckout(student, course)

    const first = await fulfillCommerceOrderAfterSettlement(payload, checkout.orderReference)
    expect(first.outcome).toBe('fulfilled')

    const before = await commerceOutboxForOrder(checkout.orderReference)
    expect(before.totalDocs).toBe(2)

    await payload.delete({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      id: before.docs.find((d) => d.notificationType === 'course_access_granted')!.id,
      overrideAccess: true,
    })

    const retry = await fulfillCommerceOrderAfterSettlement(payload, checkout.orderReference)
    expect(retry.outcome).toBe('already_fulfilled')
    const reloaded = await fulfillCommerceOrderAfterSettlement(payload, checkout.orderReference)
    expect(reloaded.outcome).toBe('already_fulfilled')

    const after = await commerceOutboxForOrder(checkout.orderReference)
    expect(after.totalDocs).toBe(2)
    expect(after.docs.filter((d) => d.notificationType === 'course_access_granted')).toHaveLength(1)
    expect(after.docs.filter((d) => d.notificationType === 'order_confirmation')).toHaveLength(1)
  })

  it('uses checkout locale snapshot on commerce notifications', async () => {
    const course = await createCommerceReadyCourse('locale-en')
    const student = await createStudent('locale-en')
    const { checkout } = await settledCheckout(student, course, { checkoutLocale: 'en' })

    await fulfillCommerceOrderAfterSettlement(payload, checkout.orderReference)
    const outbox = await commerceOutboxForOrder(checkout.orderReference)
    expect(outbox.docs.every((d) => d.locale === 'en')).toBe(true)
  })

  it('shows course in student library after fulfillment', async () => {
    const course = await createCommerceReadyCourse('lib')
    const student = await createStudent('lib')
    const { checkout } = await settledCheckout(student, course)
    await fulfillCommerceOrderAfterSettlement(payload, checkout.orderReference)

    const cookie = await mintStudentSessionCookie(payload, { id: student.id, email: student.email })
    const res = await libraryGET(
      new Request('http://localhost/api/academy/v1/me/library?locale=en', { headers: { cookie } }),
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as { library: { course: { slug: string } }[] }
    expect(body.library.some((row) => row.course.slug === course.slug)).toBe(true)
  })

  it('skips fulfillment when payment is not verified', async () => {
    enableHypTestEnv()
    const course = await createCommerceReadyCourse('unverified')
    const student = await createStudent('unverified')
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `unv-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, student, checkout, { hypFetch: mockSignFetch() })

    const result = await fulfillCommerceOrderAfterSettlement(payload, checkout.orderReference)
    expect(result.outcome).toBe('skipped')
    if (result.outcome === 'skipped') expect(result.reason).toBe('not_settled')

    const count = await payload.count({
      collection: ENROLLMENTS_COLLECTION,
      where: { student: { equals: student.id } },
      overrideAccess: true,
    })
    expect(count.totalDocs).toBe(0)
  })

  it('skips unpaid expired checkout', async () => {
    enableHypTestEnv()
    const course = await createCommerceReadyCourse('expired')
    const student = await createStudent('expired')
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `exp-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, student, checkout, { hypFetch: mockSignFetch() })

    const order = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    await payload.update({
      collection: ORDERS_COLLECTION,
      id: order.docs[0]!.id,
      data: { expiresAt: new Date(Date.now() - 3600_000).toISOString() },
      overrideAccess: true,
      context: { commerceSystem: true },
    })

    const result = await fulfillCommerceOrderAfterSettlement(payload, checkout.orderReference)
    expect(result.outcome).toBe('skipped')
    if (result.outcome === 'skipped') {
      expect(result.reason).toBe('checkout_session_expired_unpaid')
    }
  })

  it('does not fulfill after ORDER_EXPIRED gateway payment without settlement', async () => {
    enableHypTestEnv()
    const course = await createCommerceReadyCourse('exp-pay')
    const student = await createStudent('exp-pay')
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `expp-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, student, checkout, { hypFetch: mockSignFetch() })

    const orderBefore = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    await payload.update({
      collection: ORDERS_COLLECTION,
      id: orderBefore.docs[0]!.id,
      data: { expiresAt: new Date(Date.now() - 60_000).toISOString() },
      overrideAccess: true,
      context: { commerceSystem: true },
    })

    const payments = await payload.find({
      collection: PAYMENTS_COLLECTION,
      where: { order: { equals: orderBefore.docs[0]!.id } },
      limit: 1,
      overrideAccess: true,
    })

    await recordExpiredOrderGatewayPayment({
      orderReference: checkout.orderReference,
      paymentId: payments.docs[0]!.id,
      hypTransactionId: `late-${Date.now()}`,
    })

    const result = await fulfillCommerceOrderAfterSettlement(payload, checkout.orderReference)
    expect(result.outcome).toBe('skipped')
    expect(
      (await payload.count({
        collection: ENROLLMENTS_COLLECTION,
        where: { student: { equals: student.id } },
        overrideAccess: true,
      })).totalDocs,
    ).toBe(0)
  })

  it('is idempotent — parallel fulfillment creates one enrollment', async () => {
    const course = await createCommerceReadyCourse('concurrent')
    const student = await createStudent('concurrent')
    const { checkout } = await settledCheckout(student, course)

    const runs = await Promise.all(
      Array.from({ length: 8 }, () =>
        fulfillCommerceOrderAfterSettlement(payload, checkout.orderReference),
      ),
    )
    const fulfilled = runs.filter((r) => r.outcome === 'fulfilled' || r.outcome === 'already_fulfilled')
    expect(fulfilled.length).toBe(8)

    const byRef = await payload.find({
      collection: ENROLLMENTS_COLLECTION,
      where: { sourceReference: { equals: purchaseEnrollmentSourceReference(checkout.orderReference) } },
      overrideAccess: true,
    })
    expect(byRef.totalDocs).toBe(1)
  })

  it('confirm return triggers fulfillment; retry keeps payment settled', async () => {
    const course = await createCommerceReadyCourse('return')
    const student = await createStudent('return')
    enableHypTestEnv()
    const checkout = await createCheckoutOrder(payload, student, {
      courseSlug: course.slug,
      currency: 'USD',
      idempotencyKey: `ret-${Date.now()}`,
    })
    await attachHostedCheckoutToOrder(payload, student, checkout, { hypFetch: mockSignFetch() })

    const txn = `ret-txn-${Date.now()}`
    const raw = `Id=${txn}&Amount=110&Coin=2&Order=${checkout.orderReference}`
    const first = await confirmHypPaymentReturn(payload, raw, { verifyHypRedirect: mockVerifyPaid() })
    expect(first.paid).toBe(true)

    const second = await retryCommerceOrderFulfillment(payload, checkout.orderReference)
    expect(second.outcome).toBe('already_fulfilled')

    const order = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: checkout.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    expect(order.docs[0]?.paymentStatus).toBe('paid')
    expect(order.docs[0]?.fulfillmentStatus).toBe('fulfilled')
  })

  it('denies Bunny playback without enrollment even when order is paid', async () => {
    const course = await createCommerceReadyCourse('bunny')
    const student = await createStudent('bunny')
    const { checkout } = await settledCheckout(student, course)

    const lesson = await payload.create({
      collection: LESSONS_COLLECTION,
      data: {
        course: course.id,
        title: 'Fulfill playback lesson',
        sortOrder: 1,
        status: 'published',
        bunnyVideoId: 'vid-fulfill-1',
      },
      locale: 'en',
      overrideAccess: true,
      user: staffUser,
    })
    const lessonId = lesson.id

    const cookie = await mintStudentSessionCookie(payload, { id: student.id, email: student.email })
    const before = await playbackGET(
      new Request(`http://localhost/api/academy/v1/me/lessons/${lessonId}/playback`, { headers: { cookie } }),
      { params: Promise.resolve({ id: String(lessonId) }) },
    )
    expect(before.status).toBe(403)

    await fulfillCommerceOrderAfterSettlement(payload, checkout.orderReference)

    process.env.BUNNY_LIBRARY_ID = 'test-library-fulfill'
    process.env.BUNNY_TOKEN_AUTH_KEY = 'test-only-bunny-key'
    resetEnvCacheForTests()

    const after = await playbackGET(
      new Request(`http://localhost/api/academy/v1/me/lessons/${lessonId}/playback`, { headers: { cookie } }),
      { params: Promise.resolve({ id: String(lessonId) }) },
    )
    expect(after.status).toBe(200)
  })
})