// @vitest-environment node
import config from '@/payload.config'
import { GET as playbackGET } from '@/app/api/academy/v1/me/lessons/[id]/playback/route'
import {
  COURSES_COLLECTION,
  ENROLLMENTS_COLLECTION,
  LESSONS_COLLECTION,
  STUDENTS_COLLECTION,
  ADMIN_COOKIE_PREFIX,
} from '@/lib/constants'
import { resetEnvCacheForTests } from '@/lib/env'
import { normalizeEmail } from '@/lib/normalize-email'
import { getPayload, type Payload } from 'payload'
import { mintStudentSessionCookie } from '../helpers/student-session-cookie'

import { describe, it, beforeAll, beforeEach, expect } from 'vitest'

const TEST_BUNNY_LIBRARY = 'test-library-759'
const TEST_BUNNY_SIGNING_KEY = 'test-only-bunny-token-auth-key-not-real'

let payload: Payload
let staffUser: { id: number; collection: 'users'; role: 'owner' }
let staffEmail: string
const staffPassword = 'SehamAdminTest2026!'

describe('Protected lesson playback (Phase 06)', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    staffEmail = `owner-playback-${Date.now()}@test.seham`
    const admin = await payload.create({
      collection: 'users',
      data: {
        email: staffEmail,
        password: staffPassword,
        role: 'owner',
      },
      overrideAccess: true,
    })
    staffUser = { id: admin.id, collection: 'users', role: 'owner' }
  })

  beforeEach(() => {
    delete process.env.BUNNY_LIBRARY_ID
    delete process.env.BUNNY_TOKEN_AUTH_KEY
    delete process.env.BUNNY_API_KEY
    resetEnvCacheForTests()
  })

  async function enrolledStudentWithLessonVideo(videoId: string) {
    const email = normalizeEmail(`playback-${Date.now()}@example.test`)
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Play',
        lastName: 'Back',
        email,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })

    const course = await payload.find({
      collection: COURSES_COLLECTION,
      where: { slug: { equals: 'bachata-lady-style' } },
      limit: 1,
      overrideAccess: true,
    })
    const courseId = course.docs[0]!.id

    const lessons = await payload.find({
      collection: LESSONS_COLLECTION,
      where: { course: { equals: courseId } },
      limit: 1,
      overrideAccess: true,
    })
    const lesson = lessons.docs[0]!

    await payload.update({
      collection: LESSONS_COLLECTION,
      id: lesson.id,
      data: {
        bunnyVideoId: videoId,
        // Clear library override so tests use BUNNY_LIBRARY_ID from process.env.
        bunnyLibraryId: null,
        status: 'published',
      },
      overrideAccess: true,
      user: staffUser,
    })

    await payload.create({
      collection: ENROLLMENTS_COLLECTION,
      data: {
        student: student.id,
        course: courseId,
        source: 'manual',
        startsAt: new Date().toISOString(),
        status: 'active',
      },
      overrideAccess: true,
      user: staffUser,
    })

    const cookie = await mintStudentSessionCookie(payload, { id: student.id, email })
    return { student, lessonId: lesson.id, courseId, cookie }
  }

  it('denies anonymous playback', async () => {
    const res = await playbackGET(new Request('http://localhost:3000/api/academy/v1/me/lessons/1/playback'), {
      params: Promise.resolve({ id: '1' }),
    })
    expect(res.status).toBe(401)
  })

  it('denies playback without enrollment', async () => {
    const email = normalizeEmail(`no-enroll-${Date.now()}@example.test`)
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'No',
        lastName: 'Enroll',
        email,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const cookie = await mintStudentSessionCookie(payload, { id: student.id, email })

    const lessons = await payload.find({
      collection: LESSONS_COLLECTION,
      limit: 1,
      overrideAccess: true,
    })

    const res = await playbackGET(
      new Request(`http://localhost:3000/api/academy/v1/me/lessons/${lessons.docs[0]!.id}/playback`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: String(lessons.docs[0]!.id) }) },
    )
    expect(res.status).toBe(403)
  })

  it('returns bunny_unavailable when signing is not configured', async () => {
    const { cookie, lessonId } = await enrolledStudentWithLessonVideo(
      'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
    )

    const res = await playbackGET(
      new Request(`http://localhost:3000/api/academy/v1/me/lessons/${lessonId}/playback`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: String(lessonId) }) },
    )
    expect(res.status).toBe(503)
    const body = (await res.json()) as { code?: string }
    expect(body.code).toBe('bunny_unavailable')
  })

  it('issues signed embed URL for entitled student when Bunny signing is configured', async () => {
    process.env.BUNNY_LIBRARY_ID = TEST_BUNNY_LIBRARY
    process.env.BUNNY_TOKEN_AUTH_KEY = TEST_BUNNY_SIGNING_KEY
    resetEnvCacheForTests()

    const videoId = 'cccccccc-dddd-eeee-ffff-111111111111'
    const { cookie, lessonId } = await enrolledStudentWithLessonVideo(videoId)

    const res = await playbackGET(
      new Request(`http://localhost:3000/api/academy/v1/me/lessons/${lessonId}/playback`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: String(lessonId) }) },
    )
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toMatch(/private,\s*no-store/i)

    const body = (await res.json()) as {
      lessonId: number
      provider: string
      embedUrl: string
      expiresAt: string
      refreshable: boolean
    }
    expect(body.provider).toBe('bunny')
    expect(body.lessonId).toBe(lessonId)
    expect(body.refreshable).toBe(true)
    expect(body.embedUrl).toContain(`player.mediadelivery.net/embed/${TEST_BUNNY_LIBRARY}/${videoId}`)
    expect(body.embedUrl).toContain('token=')
    expect(body.embedUrl).toContain('expires=')
    expect(JSON.stringify(body)).not.toContain(TEST_BUNNY_SIGNING_KEY)
  })

  it('denies new playback credentials after enrollment revocation', async () => {
    process.env.BUNNY_LIBRARY_ID = TEST_BUNNY_LIBRARY
    process.env.BUNNY_TOKEN_AUTH_KEY = TEST_BUNNY_SIGNING_KEY
    resetEnvCacheForTests()

    const videoId = 'dddddddd-eeee-ffff-0000-222222222222'
    const { cookie, lessonId, student, courseId } = await enrolledStudentWithLessonVideo(videoId)

    const enrollments = await payload.find({
      collection: ENROLLMENTS_COLLECTION,
      where: {
        and: [{ student: { equals: student.id } }, { course: { equals: courseId } }],
      },
      overrideAccess: true,
    })

    await payload.update({
      collection: ENROLLMENTS_COLLECTION,
      id: enrollments.docs[0]!.id,
      data: { status: 'revoked', revocationReason: 'playback test revoke' },
      overrideAccess: true,
      user: staffUser,
    })

    const res = await playbackGET(
      new Request(`http://localhost:3000/api/academy/v1/me/lessons/${lessonId}/playback`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: String(lessonId) }) },
    )
    expect(res.status).toBe(403)
  })

  it('admin session cookie alone does not authorize student playback', async () => {
    process.env.BUNNY_LIBRARY_ID = TEST_BUNNY_LIBRARY
    process.env.BUNNY_TOKEN_AUTH_KEY = TEST_BUNNY_SIGNING_KEY
    resetEnvCacheForTests()

    const videoId = 'eeeeeeee-ffff-0000-1111-333333333333'
    const { lessonId } = await enrolledStudentWithLessonVideo(videoId)

    const adminLogin = await payload.login({
      collection: 'users',
      data: { email: staffEmail, password: staffPassword },
    })
    const adminCookie = `${ADMIN_COOKIE_PREFIX}-token=${adminLogin.token}`

    const res = await playbackGET(
      new Request(`http://localhost:3000/api/academy/v1/me/lessons/${lessonId}/playback`, {
        headers: { cookie: adminCookie },
      }),
      { params: Promise.resolve({ id: String(lessonId) }) },
    )
    expect(res.status).toBe(401)
  })

  it('denies suspended students', async () => {
    const email = normalizeEmail(`suspended-${Date.now()}@example.test`)
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Susp',
        lastName: 'Ended',
        email,
        password: 'SehamTest2026!',
        accountStatus: 'suspended',
      },
      overrideAccess: true,
    })
    const cookie = await mintStudentSessionCookie(payload, { id: student.id, email })
    const lessons = await payload.find({ collection: LESSONS_COLLECTION, limit: 1, overrideAccess: true })

    const res = await playbackGET(
      new Request(`http://localhost:3000/api/academy/v1/me/lessons/${lessons.docs[0]!.id}/playback`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: String(lessons.docs[0]!.id) }) },
    )
    // Suspended accounts fail session resolution (no active student principal).
    expect(res.status).toBe(401)
  })
})