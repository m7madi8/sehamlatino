// @vitest-environment node
import config from '@/payload.config'
import { GET as libraryGET } from '@/server/academy-v1/routes/me/library'
import { POST as checkoutPOST } from '@/server/academy-v1/routes/checkout/sessions'
import {
  COURSES_COLLECTION,
  ENROLLMENTS_COLLECTION,
  NOTIFICATION_OUTBOX_COLLECTION,
  ORDERS_COLLECTION,
  PAYMENTS_COLLECTION,
  PROMO_CODES_COLLECTION,
  PROMO_REDEMPTIONS_COLLECTION,
  STUDENTS_COLLECTION,
} from '@/lib/constants'
import { normalizeEmail } from '@/lib/normalize-email'
import { withPgTransaction } from '@/lib/pg-pool'
import { isPromoCodeInput, normalizePromoCode } from '@/lib/promo-code'
import { resetEnvCacheForTests } from '@/lib/env'
import { GLOBAL_PROMO_COURSE_SLUG } from '@/lib/latino5vip-promo'
import {
  LATINO5VIP_PROMO_CODE,
  STAFF_TEST_PROMO_CODE,
  STAFF_TEST_PROMO_COURSE_SLUG,
} from '@/lib/staff-test-promo'
import { resetHypConfigCacheForTests } from '@/services/hyp'
import type { Course, Student } from '@/payload-types'
import { getPayload, type Payload } from 'payload'
import { mintStudentSessionCookie } from '../helpers/student-session-cookie'

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

let payload: Payload
let staffUser: { id: number; collection: 'users'; role: 'owner' }

function origin() {
  return process.env.FRONTEND_URL ?? 'http://localhost:3000'
}

async function createLockedCourse(label: string): Promise<Course> {
  const created = await payload.create({
    collection: COURSES_COLLECTION,
    data: {
      slug: `promo-${label}-${Date.now()}`,
      title: `Promo ${label}`,
      status: 'published',
      visibility: 'public',
      purchasable: false,
      pricing: [
        { currency: 'USD', amountMinor: 33500, enabled: true, acceptedForPayment: false },
        { currency: 'ILS', amountMinor: 33500, enabled: true, acceptedForPayment: false },
      ],
      accessDuration: { kind: 'calendar_months', value: 12 },
    },
    locale: 'en',
    overrideAccess: true,
    user: staffUser,
  })
  return created as Course
}

async function createPromo(input: {
  courseSlug: string
  code?: string
  percentOff?: number
  enabled?: boolean
  maxRedemptionsPerStudent?: number
  maxTotalRedemptions?: number | null
}) {
  return payload.create({
    collection: PROMO_CODES_COLLECTION,
    data: {
      code: input.code ?? `P${Date.now()}${Math.floor(Math.random() * 1000)}`,
      courseSlug: input.courseSlug,
      discountKind: 'percent_off',
      percentOff: input.percentOff ?? 100,
      enabled: input.enabled ?? true,
      maxRedemptionsPerStudent: input.maxRedemptionsPerStudent ?? 1,
      ...(input.maxTotalRedemptions != null ? { maxTotalRedemptions: input.maxTotalRedemptions } : {}),
      notes: 'integration test promo',
    },
    overrideAccess: true,
  })
}

async function createFixedFinalPromo(input: {
  courseSlug: string
  code?: string
  fixedFinalPriceMinor?: number
  fixedFinalCurrency?: 'ILS' | 'USD'
  enabled?: boolean
}) {
  return payload.create({
    collection: PROMO_CODES_COLLECTION,
    data: {
      code: input.code ?? `F${Date.now()}`,
      courseSlug: input.courseSlug,
      discountKind: 'fixed_final_price',
      fixedFinalPriceMinor: input.fixedFinalPriceMinor ?? 500,
      fixedFinalCurrency: input.fixedFinalCurrency ?? 'ILS',
      enabled: input.enabled ?? true,
      maxRedemptionsPerStudent: 1,
      notes: 'fixed final integration promo',
    },
    overrideAccess: true,
  })
}

async function createStudent(label: string): Promise<{ student: Student; cookie: string }> {
  const email = normalizeEmail(`${label}-${Date.now()}@example.test`)
  const student = await payload.create({
    collection: STUDENTS_COLLECTION,
    data: {
      firstName: 'Promo',
      lastName: label,
      email,
      password: 'SehamTest2026!',
      accountStatus: 'active',
    },
    overrideAccess: true,
  })
  const cookie = await mintStudentSessionCookie(payload, { id: student.id, email })
  return { student: student as Student, cookie }
}

function checkoutRequest(
  cookie: string,
  body: Record<string, unknown>,
  idempotencyKey: string,
) {
  return new Request('http://localhost:3000/api/academy/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      cookie,
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
      origin: origin(),
    },
    body: JSON.stringify(body),
  })
}

describe('Promo checkout (MOHAMED100 path)', { timeout: 120_000 }, () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const admin = await payload.create({
      collection: 'users',
      data: {
        email: `owner-promo-${Date.now()}@test.seham`,
        password: 'SehamAdminTest2026!',
        role: 'owner',
      },
      overrideAccess: true,
    })
    staffUser = { id: admin.id, collection: 'users', role: 'owner' }
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('normalizes promo codes', () => {
    expect(normalizePromoCode(' mohamed 100 ')).toBe('MOHAMED100')
    expect(isPromoCodeInput('')).toBe(false)
    expect(isPromoCodeInput('  ')).toBe(false)
    expect(isPromoCodeInput('mohamed100')).toBe(true)
  })

  it('seeds MOHAMED100 for Bachata Lady Style', async () => {
    const seeded = await payload.find({
      collection: PROMO_CODES_COLLECTION,
      where: { code: { equals: 'MOHAMED100' } },
      limit: 1,
      overrideAccess: true,
    })
    expect(seeded.totalDocs).toBe(1)
    const promo = seeded.docs[0]
    expect(promo.courseSlug).toBe('bachata-lady-style')
    expect(Number(promo.percentOff)).toBe(100)
    expect(promo.enabled).toBe(true)
    expect(Number(promo.maxRedemptionsPerStudent)).toBe(1)
    expect(promo.maxTotalRedemptions == null || promo.maxTotalRedemptions === undefined).toBe(true)
  })

  it('rejects unpaid checkout without a promo on a commercially locked course', async () => {
    const course = await createLockedCourse('locked')
    const { cookie } = await createStudent('locked')
    const res = await checkoutPOST(
      checkoutRequest(cookie, { courseSlug: course.slug, currency: 'USD' }, `no-promo-${Date.now()}`),
    )
    expect(res.status).toBe(403)
    const body = (await res.json()) as { code?: string }
    expect(['commerce_not_ready', 'commerce_disabled', 'payment_currency_disabled']).toContain(
      body.code,
    )
  })

  it('redeems a 100% promo without Hyp and grants library access', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const course = await createLockedCourse('ok')
    const promo = await createPromo({ courseSlug: course.slug, code: `OK${Date.now()}` })
    const { student, cookie } = await createStudent('ok')
    const key = `promo-ok-${Date.now()}`

    const res = await checkoutPOST(
      checkoutRequest(
        cookie,
        { courseSlug: course.slug, currency: 'USD', promoCode: String(promo.code).toLowerCase() },
        key,
      ),
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      orderReference: string
      totalMinor: number
      discountMinor: number
      paymentProvider: string
      paymentSettled: boolean
      paymentStatus: string
      fulfillmentStatus: string
      checkoutUrl: string
    }
    expect(body.paymentProvider).toBe('promo')
    expect(body.paymentSettled).toBe(true)
    expect(body.totalMinor).toBe(0)
    expect(body.discountMinor).toBe(33500)
    expect(body.paymentStatus).toBe('paid')
    expect(body.fulfillmentStatus).toBe('fulfilled')
    expect(body.checkoutUrl).toMatch(/library\.html/)
    expect(fetchMock).not.toHaveBeenCalled()

    const replay = await checkoutPOST(
      checkoutRequest(
        cookie,
        { courseSlug: course.slug, currency: 'USD', promoCode: promo.code },
        key,
      ),
    )
    expect(replay.status).toBe(200)
    const replayed = (await replay.json()) as { orderReference: string }
    expect(replayed.orderReference).toBe(body.orderReference)

    const order = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderReference: { equals: body.orderReference } },
      limit: 1,
      overrideAccess: true,
    })
    expect(order.docs[0]?.paymentStatus).toBe('paid')
    expect(order.docs[0]?.fulfillmentStatus).toBe('fulfilled')
    expect(order.docs[0]?.totalMinor).toBe(0)

    const payments = await payload.find({
      collection: PAYMENTS_COLLECTION,
      where: { order: { equals: order.docs[0]!.id } },
      overrideAccess: true,
    })
    expect(payments.totalDocs).toBe(1)
    expect(payments.docs[0]?.provider).toBe('promo')
    expect(payments.docs[0]?.amountMinor).toBe(0)
    expect(payments.docs[0]?.status).toBe('succeeded')
    expect(payments.docs[0]?.verificationStatus).toBe('verified')

    const redemptions = await payload.find({
      collection: PROMO_REDEMPTIONS_COLLECTION,
      where: {
        and: [{ promo: { equals: promo.id } }, { student: { equals: student.id } }],
      },
      overrideAccess: true,
    })
    expect(redemptions.totalDocs).toBe(1)

    const enrollments = await payload.find({
      collection: ENROLLMENTS_COLLECTION,
      where: {
        and: [{ student: { equals: student.id } }, { course: { equals: course.id } }],
      },
      overrideAccess: true,
    })
    expect(enrollments.totalDocs).toBe(1)
    expect(enrollments.docs[0]?.source).toBe('purchase')
    expect(enrollments.docs[0]?.status).toBe('active')

    const library = await libraryGET(
      new Request('http://localhost/api/academy/v1/me/library?locale=en', { headers: { cookie } }),
    )
    expect(library.status).toBe(200)
    const libraryBody = (await library.json()) as { library: { course: { slug: string } }[] }
    expect(libraryBody.library.some((row) => row.course.slug === course.slug)).toBe(true)

    const outbox = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: {
        or: [
          { eventReference: { equals: `order_confirmation:${body.orderReference}` } },
          { eventReference: { equals: `course_access_granted:${body.orderReference}` } },
          { eventReference: { equals: `payment_confirmation:${body.orderReference}` } },
          { eventReference: { equals: `invoice_email:${body.orderReference}` } },
        ],
      },
      limit: 10,
      overrideAccess: true,
    })
    expect(outbox.docs.map((doc) => doc.notificationType).sort()).toEqual([
      'course_access_granted',
      'order_confirmation',
    ])
    const receipt = outbox.docs.find((doc) => doc.notificationType === 'order_confirmation')
    const summary = receipt?.payloadSummary as { amountMinor?: number; discountMinor?: number }
    expect(summary?.amountMinor).toBe(0)
    expect(summary?.discountMinor).toBe(33500)
  })

  it('allows one redemption per student', async () => {
    const course = await createLockedCourse('once')
    const promo = await createPromo({ courseSlug: course.slug })
    const { student, cookie } = await createStudent('once')

    const first = await checkoutPOST(
      checkoutRequest(
        cookie,
        { courseSlug: course.slug, currency: 'USD', promoCode: promo.code },
        `once-a-${Date.now()}`,
      ),
    )
    expect(first.status).toBe(200)

    const whileEnrolled = await checkoutPOST(
      checkoutRequest(
        cookie,
        { courseSlug: course.slug, currency: 'USD', promoCode: promo.code },
        `once-b-${Date.now()}`,
      ),
    )
    expect(whileEnrolled.status).toBe(409)
    expect(((await whileEnrolled.json()) as { code?: string }).code).toBe('already_enrolled')

    const enrollment = await payload.find({
      collection: ENROLLMENTS_COLLECTION,
      where: {
        and: [{ student: { equals: student.id } }, { course: { equals: course.id } }],
      },
      limit: 1,
      overrideAccess: true,
    })
    await withPgTransaction(async (client) => {
      await client.query(
        `UPDATE enrollments
         SET status = 'revoked'::enum_enrollments_status,
             revoked_at = now(),
             updated_at = now()
         WHERE id = $1`,
        [enrollment.docs[0]!.id],
      )
    })

    const afterRevoke = await checkoutPOST(
      checkoutRequest(
        cookie,
        { courseSlug: course.slug, currency: 'USD', promoCode: promo.code },
        `once-c-${Date.now()}`,
      ),
    )
    expect(afterRevoke.status).toBe(409)
    expect(((await afterRevoke.json()) as { code?: string }).code).toBe('promo_already_used')
  })

  it('rejects a disabled, mismatched, invalid, or non-100% promo', async () => {
    const course = await createLockedCourse('reject')
    const other = await createLockedCourse('other')
    const { cookie } = await createStudent('reject')

    const invalid = await checkoutPOST(
      checkoutRequest(
        cookie,
        { courseSlug: course.slug, currency: 'USD', promoCode: 'NO-SUCH-CODE' },
        `rej-invalid-${Date.now()}`,
      ),
    )
    expect(invalid.status).toBe(400)
    expect(((await invalid.json()) as { code?: string }).code).toBe('promo_invalid')

    const disabled = await createPromo({ courseSlug: course.slug, enabled: false })
    const disabledRes = await checkoutPOST(
      checkoutRequest(
        cookie,
        { courseSlug: course.slug, currency: 'USD', promoCode: disabled.code },
        `rej-disabled-${Date.now()}`,
      ),
    )
    expect(disabledRes.status).toBe(403)
    expect(((await disabledRes.json()) as { code?: string }).code).toBe('promo_disabled')

    const mismatch = await createPromo({ courseSlug: other.slug })
    const mismatchRes = await checkoutPOST(
      checkoutRequest(
        cookie,
        { courseSlug: course.slug, currency: 'USD', promoCode: mismatch.code },
        `rej-mismatch-${Date.now()}`,
      ),
    )
    expect(mismatchRes.status).toBe(403)
    expect(((await mismatchRes.json()) as { code?: string }).code).toBe('promo_course_mismatch')

    const fifty = await createPromo({ courseSlug: course.slug, percentOff: 50 })
    const fiftyRes = await checkoutPOST(
      checkoutRequest(
        cookie,
        { courseSlug: course.slug, currency: 'USD', promoCode: fifty.code },
        `rej-fifty-${Date.now()}`,
      ),
    )
    expect(fiftyRes.status).toBe(400)
    expect(((await fiftyRes.json()) as { code?: string }).code).toBe('promo_unsupported')
  })

  it('enforces a global redemption cap', async () => {
    const course = await createLockedCourse('cap')
    const promo = await createPromo({ courseSlug: course.slug, maxTotalRedemptions: 1 })
    const a = await createStudent('cap-a')
    const b = await createStudent('cap-b')

    const first = await checkoutPOST(
      checkoutRequest(
        a.cookie,
        { courseSlug: course.slug, currency: 'USD', promoCode: promo.code },
        `cap-a-${Date.now()}`,
      ),
    )
    expect(first.status).toBe(200)

    const second = await checkoutPOST(
      checkoutRequest(
        b.cookie,
        { courseSlug: course.slug, currency: 'USD', promoCode: promo.code },
        `cap-b-${Date.now()}`,
      ),
    )
    expect(second.status).toBe(403)
    expect(((await second.json()) as { code?: string }).code).toBe('promo_exhausted')
  })

  it('lets staff disable a code but not rewrite its rules', async () => {
    const course = await createLockedCourse('staff')
    const promo = await createPromo({ courseSlug: course.slug })

    await expect(
      payload.update({
        collection: PROMO_CODES_COLLECTION,
        id: promo.id,
        data: { courseSlug: 'something-else' },
        overrideAccess: true,
        user: staffUser,
      }),
    ).rejects.toThrow(/cannot be changed/i)

    const disabled = await payload.update({
      collection: PROMO_CODES_COLLECTION,
      id: promo.id,
      data: { enabled: false },
      overrideAccess: false,
      user: staffUser,
    })
    expect(disabled.enabled).toBe(false)

    const { cookie } = await createStudent('staff')
    const res = await checkoutPOST(
      checkoutRequest(
        cookie,
        { courseSlug: course.slug, currency: 'USD', promoCode: promo.code },
        `staff-${Date.now()}`,
      ),
    )
    expect(res.status).toBe(403)
    expect(((await res.json()) as { code?: string }).code).toBe('promo_disabled')
  })

  describe('MOHAMED100 on private bachata-lady-style (staff test)', () => {
    async function ensurePrivateBachataLadyStyle(): Promise<Course> {
      const found = await payload.find({
        collection: COURSES_COLLECTION,
        where: { slug: { equals: STAFF_TEST_PROMO_COURSE_SLUG } },
        limit: 1,
        overrideAccess: true,
      })
      if (found.docs[0]) {
        const updated = await payload.update({
          collection: COURSES_COLLECTION,
          id: found.docs[0].id,
          data: {
            status: 'published',
            visibility: 'private',
            purchasable: false,
            commercialReady: false,
          },
          overrideAccess: true,
          user: staffUser,
        })
        return updated as Course
      }
      const created = await payload.create({
        collection: COURSES_COLLECTION,
        data: {
          slug: STAFF_TEST_PROMO_COURSE_SLUG,
          title: 'Bachata Lady Style',
          status: 'published',
          visibility: 'private',
          purchasable: false,
          commercialReady: false,
          pricing: [
            { currency: 'USD', amountMinor: 33500, enabled: true, acceptedForPayment: false },
            { currency: 'ILS', amountMinor: 33500, enabled: true, acceptedForPayment: false },
          ],
          accessDuration: { kind: 'calendar_months', value: 12 },
        },
        locale: 'en',
        overrideAccess: true,
        user: staffUser,
      })
      return created as Course
    }

    async function staffMohamedPromoId(): Promise<number> {
      const row = await payload.find({
        collection: PROMO_CODES_COLLECTION,
        where: { code: { equals: STAFF_TEST_PROMO_CODE } },
        limit: 1,
        overrideAccess: true,
      })
      expect(row.totalDocs).toBe(1)
      return row.docs[0]!.id as number
    }

    it('redeems MOHAMED100 on private bachata without Hyp', async () => {
      const fetchMock = vi.fn()
      vi.stubGlobal('fetch', fetchMock)

      await ensurePrivateBachataLadyStyle()
      const { cookie } = await createStudent('priv-bachata-ok')

      const res = await checkoutPOST(
        checkoutRequest(
          cookie,
          {
            courseSlug: STAFF_TEST_PROMO_COURSE_SLUG,
            currency: 'USD',
            promoCode: 'mohamed100',
          },
          `priv-bachata-mohamed-${Date.now()}`,
        ),
      )
      expect(res.status).toBe(200)
      const body = (await res.json()) as {
        paymentProvider: string
        paymentSettled: boolean
        totalMinor: number
        fulfillmentStatus: string
      }
      expect(body.paymentProvider).toBe('promo')
      expect(body.paymentSettled).toBe(true)
      expect(body.totalMinor).toBe(0)
      expect(body.fulfillmentStatus).toBe('fulfilled')
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('rejects another 100% promo on private bachata-lady-style', async () => {
      await ensurePrivateBachataLadyStyle()
      const promo = await createPromo({
        courseSlug: STAFF_TEST_PROMO_COURSE_SLUG,
        code: `PRIV${Date.now()}`,
      })
      const { cookie } = await createStudent('priv-bachata-other')

      const res = await checkoutPOST(
        checkoutRequest(
          cookie,
          {
            courseSlug: STAFF_TEST_PROMO_COURSE_SLUG,
            currency: 'USD',
            promoCode: promo.code,
          },
          `priv-bachata-other-${Date.now()}`,
        ),
      )
      expect(res.status).toBe(403)
      expect(((await res.json()) as { code?: string }).code).toBe('course_not_purchasable')
    })

    it('rejects MOHAMED100 on private bachata when disabled', async () => {
      await ensurePrivateBachataLadyStyle()
      const promoId = await staffMohamedPromoId()
      const before = await payload.findByID({
        collection: PROMO_CODES_COLLECTION,
        id: promoId,
        overrideAccess: true,
      })
      const wasEnabled = before.enabled !== false

      try {
        await payload.update({
          collection: PROMO_CODES_COLLECTION,
          id: promoId,
          data: { enabled: false },
          overrideAccess: false,
          user: staffUser,
        })
        const { cookie } = await createStudent('priv-bachata-off')

        const res = await checkoutPOST(
          checkoutRequest(
            cookie,
            {
              courseSlug: STAFF_TEST_PROMO_COURSE_SLUG,
              currency: 'USD',
              promoCode: STAFF_TEST_PROMO_CODE,
            },
            `priv-bachata-off-${Date.now()}`,
          ),
        )
        expect(res.status).toBe(403)
        expect(((await res.json()) as { code?: string }).code).toBe('promo_disabled')
      } finally {
        if (wasEnabled) {
          await payload.update({
            collection: PROMO_CODES_COLLECTION,
            id: promoId,
            data: { enabled: true },
            overrideAccess: false,
            user: staffUser,
          })
        }
      }
    })

    it('rejects normal checkout without promo on private bachata-lady-style', async () => {
      await ensurePrivateBachataLadyStyle()
      const { cookie } = await createStudent('priv-bachata-nopromo')

      const res = await checkoutPOST(
        checkoutRequest(
          cookie,
          { courseSlug: STAFF_TEST_PROMO_COURSE_SLUG, currency: 'USD' },
          `priv-bachata-nopromo-${Date.now()}`,
        ),
      )
      expect(res.status).toBe(403)
      const code = ((await res.json()) as { code?: string }).code
      expect(['course_not_purchasable', 'commerce_disabled', 'commerce_not_ready']).toContain(code)
    })
  })

  describe('fixed final price promos (LATINO5VIP pattern)', () => {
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

    function mockHypSignFetch(signed = 'action=pay&signature=abc123&Amount=5') {
      return vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => signed,
      } as Response)
    }

    afterEach(() => {
      process.env = { ...envSnapshot }
      resetHypConfigCacheForTests()
      resetEnvCacheForTests()
      vi.unstubAllGlobals()
    })

    it('prices checkout at 5 ILS (500 minor) from 335 ILS and sends 5 ILS to Hyp', async () => {
      enableHypTestEnv()
      const fetchMock = mockHypSignFetch()
      vi.stubGlobal('fetch', fetchMock)

      const course = await createLockedCourse('fixed5')
      const promo = await createFixedFinalPromo({
        courseSlug: course.slug,
        code: `LATINO5VIP-${Date.now()}`,
        fixedFinalPriceMinor: 500,
        fixedFinalCurrency: 'ILS',
      })
      const { cookie } = await createStudent('fixed5')

      const res = await checkoutPOST(
        checkoutRequest(
          cookie,
          { courseSlug: course.slug, currency: 'ILS', promoCode: promo.code },
          `fixed5-${Date.now()}`,
        ),
      )
      expect(res.status).toBe(200)
      const body = (await res.json()) as {
        orderReference: string
        totalMinor: number
        discountMinor: number
        paymentSettled: boolean
        checkoutUrl: string
      }
      expect(body.totalMinor).toBe(500)
      expect(body.discountMinor).toBe(33000)
      expect(body.paymentSettled).toBe(false)
      expect(body.checkoutUrl).toContain('signature=')
      expect(fetchMock).toHaveBeenCalled()

      const orders = await payload.find({
        collection: ORDERS_COLLECTION,
        where: { orderReference: { equals: body.orderReference } },
        overrideAccess: true,
      })
      const order = orders.docs[0]!
      expect(order.subtotalMinor).toBe(33500)
      expect(order.discountMinor).toBe(33000)
      expect(order.totalMinor).toBe(500)
      expect(order.currency).toBe('ILS')
      expect(order.orderStatus).toBe('pending')
      expect(order.paymentStatus).toBe('unpaid')

      const payments = await payload.find({
        collection: PAYMENTS_COLLECTION,
        where: { order: { equals: order.id } },
        overrideAccess: true,
      })
      expect(payments.docs[0]?.amountMinor).toBe(500)
      expect(payments.docs[0]?.currency).toBe('ILS')

      const redemptions = await payload.find({
        collection: PROMO_REDEMPTIONS_COLLECTION,
        where: {
          and: [
            { promo: { equals: promo.id } },
            { order: { equals: order.id } },
          ],
        },
        overrideAccess: true,
      })
      expect(redemptions.totalDocs).toBe(1)

      const hypUrl = String(fetchMock.mock.calls[0]?.[0] ?? '')
      const hypParams = new URL(hypUrl).searchParams
      expect(hypParams.get('action')).toBe('APISign')
      expect(hypParams.get('What')).toBe('SIGN')
      // Hyp Amount is major units. 500 minor ILS is 5, not a 500 ILS charge.
      expect(hypParams.get('Amount')).toBe('5')
      expect(hypParams.get('Coin')).toBe('1')
      expect(hypUrl.startsWith('https://pay.hyp.co.il/')).toBe(true)
    })

    it('resumes pending promo order when pay uses a different idempotency key than promo quote', async () => {
      enableHypTestEnv()
      const fetchMock = mockHypSignFetch()
      vi.stubGlobal('fetch', fetchMock)

      const course = await createLockedCourse('resume-key')
      const promo = await createFixedFinalPromo({
        courseSlug: course.slug,
        fixedFinalPriceMinor: 500,
        fixedFinalCurrency: 'ILS',
      })
      const { cookie } = await createStudent('resume-key')
      const quoteKey = `promo-quote-${course.slug}-ILS-${promo.code.toLowerCase()}`
      const payKey = `checkout-${course.slug}-ILS-${Date.now()}`

      const first = await checkoutPOST(
        checkoutRequest(
          cookie,
          { courseSlug: course.slug, currency: 'ILS', promoCode: promo.code },
          quoteKey,
        ),
      )
      expect(first.status).toBe(200)
      const firstBody = (await first.json()) as { orderReference: string; checkoutUrl: string }
      expect(firstBody.checkoutUrl).toContain('signature=')

      const second = await checkoutPOST(
        checkoutRequest(
          cookie,
          { courseSlug: course.slug, currency: 'ILS', promoCode: promo.code },
          payKey,
        ),
      )
      expect(second.status).toBe(200)
      const secondBody = (await second.json()) as { orderReference: string; checkoutUrl: string }
      expect(secondBody.orderReference).toBe(firstBody.orderReference)
      expect(secondBody.checkoutUrl).toContain('signature=')

      const orderCount = await payload.count({
        collection: ORDERS_COLLECTION,
        where: { orderReference: { equals: firstBody.orderReference } },
        overrideAccess: true,
      })
      expect(orderCount.totalDocs).toBe(1)
    })

    it('rejects fixed promo on another course', async () => {
      enableHypTestEnv()
      vi.stubGlobal('fetch', mockHypSignFetch())
      const course = await createLockedCourse('fixed-mismatch-a')
      const other = await createLockedCourse('fixed-mismatch-b')
      const promo = await createFixedFinalPromo({ courseSlug: other.slug })
      const { cookie } = await createStudent('fixed-mismatch')

      const res = await checkoutPOST(
        checkoutRequest(
          cookie,
          { courseSlug: course.slug, currency: 'ILS', promoCode: promo.code },
          `fixed-mismatch-${Date.now()}`,
        ),
      )
      expect(res.status).toBe(403)
      expect(((await res.json()) as { code?: string }).code).toBe('promo_course_mismatch')
    })

    it('rejects disabled fixed promo', async () => {
      const course = await createLockedCourse('fixed-off')
      const promo = await createFixedFinalPromo({ courseSlug: course.slug, enabled: false })
      const { cookie } = await createStudent('fixed-off')

      const res = await checkoutPOST(
        checkoutRequest(
          cookie,
          { courseSlug: course.slug, currency: 'ILS', promoCode: promo.code },
          `fixed-off-${Date.now()}`,
        ),
      )
      expect(res.status).toBe(403)
      expect(((await res.json()) as { code?: string }).code).toBe('promo_disabled')
    })

    it('rejects client tampered totalMinor', async () => {
      const course = await createLockedCourse('fixed-tamper')
      const promo = await createFixedFinalPromo({ courseSlug: course.slug })
      const { cookie } = await createStudent('fixed-tamper')

      const res = await checkoutPOST(
        checkoutRequest(
          cookie,
          {
            courseSlug: course.slug,
            currency: 'ILS',
            promoCode: promo.code,
            totalMinor: 1,
          },
          `fixed-tamper-${Date.now()}`,
        ),
      )
      expect(res.status).toBe(400)
      expect(((await res.json()) as { code?: string }).code).toBe('price_tampering')
    })

    it('allows staff to change fixedFinalPriceMinor in DB only', async () => {
      const course = await createLockedCourse('fixed-staff-edit')
      const promo = await createFixedFinalPromo({
        courseSlug: course.slug,
        fixedFinalPriceMinor: 500,
      })
      const updated = await payload.update({
        collection: PROMO_CODES_COLLECTION,
        id: promo.id,
        data: { fixedFinalPriceMinor: 600 },
        overrideAccess: false,
        user: staffUser,
      })
      expect(updated.fixedFinalPriceMinor).toBe(600)
    })

    it('exposes seeded LATINO5VIP row after migration', async () => {
      const row = await payload.find({
        collection: PROMO_CODES_COLLECTION,
        where: { code: { equals: LATINO5VIP_PROMO_CODE } },
        limit: 1,
        overrideAccess: true,
      })
      expect(row.totalDocs).toBe(1)
      const promo = row.docs[0]!
      expect(promo.courseSlug).toBe(GLOBAL_PROMO_COURSE_SLUG)
      expect(promo.discountKind).toBe('percent_off')
      expect(promo.percentOff).toBe(99)
      expect(promo.repeatablePerStudent).toBe(true)
      expect(promo.enabled).toBe(true)
    })

    it('prices course checkout at 1% of catalog with LATINO5VIP and sends Hyp the discounted ILS total', async () => {
      enableHypTestEnv()
      const fetchMock = mockHypSignFetch('action=pay&signature=abc&Amount=3.35')
      vi.stubGlobal('fetch', fetchMock)

      const course = await createLockedCourse('vip99')
      const { cookie } = await createStudent('vip99')

      const res = await checkoutPOST(
        checkoutRequest(
          cookie,
          { courseSlug: course.slug, currency: 'ILS', promoCode: LATINO5VIP_PROMO_CODE },
          `vip99-${Date.now()}`,
        ),
      )
      expect(res.status).toBe(200)
      const body = (await res.json()) as { totalMinor: number; discountMinor: number; paymentSettled: boolean }
      expect(body.discountMinor).toBe(33_165)
      expect(body.totalMinor).toBe(335)
      expect(body.paymentSettled).toBe(false)
      expect(fetchMock).toHaveBeenCalled()
      const hypParams = new URL(String(fetchMock.mock.calls[0]?.[0] ?? '')).searchParams
      expect(hypParams.get('Amount')).toBe('3.35')
    })
  })
})
