// @vitest-environment node
import config from '@/payload.config'
import { POST as checkoutPOST } from '@/server/academy-v1/routes/checkout/sessions'
import { GET as courseAccessGET } from '@/server/academy-v1/routes/me/courses/[slug]'
import { GET as lessonAccessGET } from '@/server/academy-v1/routes/me/lessons/[id]'
import { GET as libraryGET } from '@/server/academy-v1/routes/me/library'
import { GET as playbackGET } from '@/server/academy-v1/routes/me/lessons/[id]/playback'
import {
  BACHATA_LADY_STYLE_ACCESS_POLICY,
  BACHATA_LADY_STYLE_SLUG,
} from '@/lib/bachata-course-access'
import { computeExpiresAtUTC } from '@/lib/access-policy-snapshot'
import { computePlaybackExpiryUnix } from '@/lib/bunny-playback'
import {
  COURSES_COLLECTION,
  ENROLLMENTS_COLLECTION,
  GIFT_PRODUCTS_COLLECTION,
  LESSONS_COLLECTION,
  STUDENTS_COLLECTION,
} from '@/lib/constants'
import { resetEnvCacheForTests } from '@/lib/env'
import { normalizeEmail } from '@/lib/normalize-email'
import { STAFF_TEST_PROMO_CODE } from '@/lib/staff-test-promo'
import { issueTestGiftVoucher, redeemGiftVoucher } from '@/services/gift-redemption'
import { getPayload, type Payload } from 'payload'
import { mintStudentSessionCookie } from '../helpers/student-session-cookie'

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

function checkoutRequest(cookie: string, body: Record<string, unknown>, idempotencyKey: string) {
  return new Request('http://localhost:3000/api/academy/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      cookie,
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
      origin: process.env.FRONTEND_URL ?? 'http://localhost:3000',
    },
    body: JSON.stringify(body),
  })
}

const TEST_BUNNY_LIBRARY = 'test-library-bachata-access'
const TEST_BUNNY_SIGNING_KEY = 'test-bachata-bunny-signing-key'

let payload: Payload
let staffUser: { id: number; collection: 'users'; role: 'owner' }
let bachataCourseId: number
let bachataLessonId: number
let otherCourseId: number
let onlineGiftProductId: number

const envSnapshot = { ...process.env }

function restoreEnv() {
  process.env = { ...envSnapshot }
  resetEnvCacheForTests()
}

describe('Bachata lady-style 12-month access', { timeout: 120_000 }, () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const admin = await payload.create({
      collection: 'users',
      data: {
        email: `owner-bachata-access-${Date.now()}@test.seham`,
        password: 'SehamAdminTest2026!',
        role: 'owner',
      },
      overrideAccess: true,
    })
    staffUser = { id: admin.id, collection: 'users', role: 'owner' }

    const bachata = await payload.find({
      collection: COURSES_COLLECTION,
      where: { slug: { equals: BACHATA_LADY_STYLE_SLUG } },
      limit: 1,
      overrideAccess: true,
    })
    bachataCourseId = bachata.docs[0]!.id

    const lessons = await payload.find({
      collection: LESSONS_COLLECTION,
      where: { course: { equals: bachataCourseId } },
      limit: 1,
      overrideAccess: true,
    })
    bachataLessonId = lessons.docs[0]!.id

    await payload.update({
      collection: LESSONS_COLLECTION,
      id: bachataLessonId,
      data: {
        bunnyVideoId: 'bachata-test-video-id',
        bunnyLibraryId: null,
        videoProvider: 'bunny',
        videoConfigured: true,
        status: 'published',
      },
      overrideAccess: true,
      user: staffUser,
    })

    const other = await payload.create({
      collection: COURSES_COLLECTION,
      data: {
        slug: `lifetime-other-${Date.now()}`,
        title: 'Lifetime other course',
        status: 'published',
        visibility: 'public',
        purchasable: true,
        accessDuration: { kind: 'lifetime' },
        pricing: [{ currency: 'USD', amountMinor: 100, enabled: true, acceptedForPayment: true }],
        commercialReady: true,
      },
      locale: 'en',
      overrideAccess: true,
      user: staffUser,
    })
    otherCourseId = other.id

    const giftProduct = await payload.find({
      collection: GIFT_PRODUCTS_COLLECTION,
      where: { slug: { equals: 'online-course-gift' } },
      limit: 1,
      overrideAccess: true,
    })
    onlineGiftProductId =
      giftProduct.docs[0]?.id ??
      (
        await payload.create({
          collection: GIFT_PRODUCTS_COLLECTION,
          data: {
            slug: 'online-course-gift',
            giftType: 'online_course',
            modalProgramValue: 'online-course',
            fulfillmentMode: 'digital_course',
            relatedCourse: bachataCourseId,
            status: 'published',
            title: 'Online course gift',
            pricing: [{ currency: 'USD', amountMinor: 11000, purchasable: false }],
          },
          overrideAccess: true,
        })
      ).id
  })

  afterEach(() => {
    restoreEnv()
    vi.restoreAllMocks()
  })

  async function createStudent(label: string) {
    const email = normalizeEmail(`bachata-${label}-${Date.now()}@example.test`)
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Bachata',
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

  it('catalog bachata course advertises 12 calendar months', async () => {
    const course = await payload.findByID({
      collection: COURSES_COLLECTION,
      id: bachataCourseId,
      overrideAccess: true,
    })
    expect(course.accessDuration).toEqual(BACHATA_LADY_STYLE_ACCESS_POLICY)
  })

  it('purchase fulfillment sets 12 months from activation', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const { student, cookie } = await createStudent('purchase')
    const res = await checkoutPOST(
      checkoutRequest(
        cookie,
        {
          courseSlug: BACHATA_LADY_STYLE_SLUG,
          currency: 'USD',
          promoCode: STAFF_TEST_PROMO_CODE,
        },
        `bachata-purchase-${Date.now()}`,
      ),
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as { fulfillmentStatus: string }
    expect(body.fulfillmentStatus).toBe('fulfilled')

    const enrollments = await payload.find({
      collection: ENROLLMENTS_COLLECTION,
      where: { student: { equals: student.id }, course: { equals: bachataCourseId } },
      overrideAccess: true,
    })
    const row = enrollments.docs[0]!
    expect(row.source).toBe('purchase')
    expect(row.expiresAt).toBeTruthy()
    const expected = computeExpiresAtUTC(new Date(row.startsAt), BACHATA_LADY_STYLE_ACCESS_POLICY)
    expect(row.expiresAt).toBe(expected?.toISOString())
  })

  it('gift redemption sets 12 months from redemption time', async () => {
    const { student } = await createStudent('gift')
    const issued = await issueTestGiftVoucher(payload, {
      giftProductId: onlineGiftProductId,
      recipientEmail: student.email,
    })
    const redeemAt = new Date('2025-06-10T14:30:00.000Z')
    const result = await redeemGiftVoucher(payload, student, issued.redemptionCode, redeemAt)
    expect(result.enrollmentId).toBeTruthy()

    const enrollment = await payload.findByID({
      collection: ENROLLMENTS_COLLECTION,
      id: result.enrollmentId!,
      overrideAccess: true,
    })
    expect(enrollment.source).toBe('gift')
    expect(enrollment.startsAt).toBe(redeemAt.toISOString())
    const expected = computeExpiresAtUTC(redeemAt, BACHATA_LADY_STYLE_ACCESS_POLICY)
    expect(enrollment.expiresAt).toBe(expected?.toISOString())
  })

  it('denies library, course, lesson, and playback at expiration boundary', async () => {
    process.env.BUNNY_LIBRARY_ID = TEST_BUNNY_LIBRARY
    process.env.BUNNY_TOKEN_AUTH_KEY = TEST_BUNNY_SIGNING_KEY
    resetEnvCacheForTests()

    const { student, cookie } = await createStudent('boundary')
    const futureExpires = new Date(Date.now() + 7 * 86400000).toISOString()
    const pastExpires = new Date(Date.now() - 60_000).toISOString()
    const pastStarts = new Date(Date.now() - 400 * 86400000).toISOString()

    await payload.create({
      collection: ENROLLMENTS_COLLECTION,
      data: {
        student: student.id,
        course: bachataCourseId,
        source: 'manual',
        startsAt: new Date(Date.now() - 86400000).toISOString(),
        expiresAt: futureExpires,
        status: 'active',
        accessPolicySnapshot: {
          ...BACHATA_LADY_STYLE_ACCESS_POLICY,
          courseId: bachataCourseId,
          courseSlug: BACHATA_LADY_STYLE_SLUG,
          snapshottedAt: new Date().toISOString(),
        },
      },
      overrideAccess: true,
      user: staffUser,
    })

    const activeRes = await courseAccessGET(
      new Request(`http://localhost/api/academy/v1/me/courses/${BACHATA_LADY_STYLE_SLUG}?locale=en`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ slug: BACHATA_LADY_STYLE_SLUG }) },
    )
    expect(activeRes.status).toBe(200)
    const enrollments = await payload.find({
      collection: ENROLLMENTS_COLLECTION,
      where: { student: { equals: student.id } },
      overrideAccess: true,
    })
    await payload.update({
      collection: ENROLLMENTS_COLLECTION,
      id: enrollments.docs[0]!.id,
      data: { startsAt: pastStarts, expiresAt: pastExpires, status: 'active' },
      overrideAccess: true,
      user: staffUser,
    })

    const libRes = await libraryGET(
      new Request('http://localhost/api/academy/v1/me/library?locale=en', { headers: { cookie } }),
    )
    const libBody = (await libRes.json()) as { library: { course: { slug: string } }[] }
    expect(libBody.library.some((r) => r.course.slug === BACHATA_LADY_STYLE_SLUG)).toBe(false)

    const courseRes = await courseAccessGET(
      new Request(`http://localhost/api/academy/v1/me/courses/${BACHATA_LADY_STYLE_SLUG}?locale=en`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ slug: BACHATA_LADY_STYLE_SLUG }) },
    )
    expect(courseRes.status).toBe(403)
    expect(((await courseRes.json()) as { code: string }).code).toBe('enrollment_inactive')

    const lessonRes = await lessonAccessGET(
      new Request(`http://localhost/api/academy/v1/me/lessons/${bachataLessonId}?locale=en`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: String(bachataLessonId) }) },
    )
    expect(lessonRes.status).toBe(403)

    const playbackRes = await playbackGET(
      new Request(`http://localhost/api/academy/v1/me/lessons/${bachataLessonId}/playback`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: String(bachataLessonId) }) },
    )
    expect(playbackRes.status).toBe(403)
  })

  it('playback token TTL does not exceed remaining enrollment time', () => {
    const enrollEnd = new Date(Date.now() + 30 * 60 * 1000).toISOString()
    const unix = computePlaybackExpiryUnix({
      nowMs: Date.now(),
      ttlSeconds: 3600,
      enrollmentExpiresAt: enrollEnd,
    })
    expect(unix).toBeLessThanOrEqual(Math.floor(new Date(enrollEnd).getTime() / 1000))
  })

  it('legacy gift row without expires_at still expires via snapshot derivation', async () => {
    const startsAt = new Date(Date.now() - 400 * 86400000)
    const { student, cookie } = await createStudent('legacy-gift')
    await payload.create({
      collection: ENROLLMENTS_COLLECTION,
      data: {
        student: student.id,
        course: bachataCourseId,
        source: 'gift',
        sourceReference: `test-legacy-${Date.now()}`,
        startsAt: startsAt.toISOString(),
        expiresAt: null,
        status: 'active',
        accessPolicySnapshot: {
          ...BACHATA_LADY_STYLE_ACCESS_POLICY,
          courseId: bachataCourseId,
          courseSlug: BACHATA_LADY_STYLE_SLUG,
          snapshottedAt: startsAt.toISOString(),
        },
      },
      overrideAccess: true,
      user: staffUser,
    })

    const res = await courseAccessGET(
      new Request(`http://localhost/api/academy/v1/me/courses/${BACHATA_LADY_STYLE_SLUG}?locale=en`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ slug: BACHATA_LADY_STYLE_SLUG }) },
    )
    expect(res.status).toBe(403)
  })

  it('lifetime other course manual grant stays active without expires_at', async () => {
    const { student, cookie } = await createStudent('other-lifetime')
    await payload.create({
      collection: ENROLLMENTS_COLLECTION,
      data: {
        student: student.id,
        course: otherCourseId,
        source: 'manual',
        startsAt: new Date().toISOString(),
        status: 'active',
      },
      overrideAccess: true,
      user: staffUser,
    })

    const other = await payload.findByID({
      collection: COURSES_COLLECTION,
      id: otherCourseId,
      overrideAccess: true,
    })
    const res = await courseAccessGET(
      new Request(`http://localhost/api/academy/v1/me/courses/${other.slug}?locale=en`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ slug: other.slug }) },
    )
    expect(res.status).toBe(200)
  })

  it('revoked bachata enrollment remains denied', async () => {
    const { student, cookie } = await createStudent('revoked')
    const enr = await payload.create({
      collection: ENROLLMENTS_COLLECTION,
      data: {
        student: student.id,
        course: bachataCourseId,
        source: 'manual',
        startsAt: new Date().toISOString(),
        expiresAt: computeExpiresAtUTC(new Date(), BACHATA_LADY_STYLE_ACCESS_POLICY)?.toISOString(),
        status: 'active',
      },
      overrideAccess: true,
      user: staffUser,
    })
    await payload.update({
      collection: ENROLLMENTS_COLLECTION,
      id: enr.id,
      data: { status: 'revoked', revocationReason: 'test' },
      overrideAccess: true,
      user: staffUser,
    })

    const res = await courseAccessGET(
      new Request(`http://localhost/api/academy/v1/me/courses/${BACHATA_LADY_STYLE_SLUG}?locale=en`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ slug: BACHATA_LADY_STYLE_SLUG }) },
    )
    expect(res.status).toBe(403)
  })
})