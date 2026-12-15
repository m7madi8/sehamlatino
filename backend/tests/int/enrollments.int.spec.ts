// @vitest-environment node
import config from '@/payload.config'
import { GET as libraryGET } from '@/app/api/academy/v1/me/library/route'
import { GET as courseAccessGET } from '@/app/api/academy/v1/me/courses/[slug]/route'
import { GET as lessonAccessGET } from '@/app/api/academy/v1/me/lessons/[id]/route'
import { COURSES_COLLECTION, ENROLLMENTS_COLLECTION, STUDENTS_COLLECTION } from '@/lib/constants'
import { normalizeEmail } from '@/lib/normalize-email'
import { getPayload, type Payload } from 'payload'
import { mintStudentSessionCookie } from '../helpers/student-session-cookie'

import { describe, it, beforeAll, expect } from 'vitest'

let payload: Payload
let staffUser: { id: number; collection: 'users'; role: 'owner' }

describe('Enrollments & entitlements (Phase 05)', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const admin = await payload.create({
      collection: 'users',
      data: {
        email: `owner-${Date.now()}@test.seham`,
        password: 'SehamAdminTest2026!',
        role: 'owner',
      },
      overrideAccess: true,
    })
    staffUser = { id: admin.id, collection: 'users', role: 'owner' }
  })

  it('guest cannot read library', async () => {
    const res = await libraryGET(new Request('http://localhost:3000/api/academy/v1/me/library'))
    expect(res.status).toBe(401)
  })

  it('full manual grant → library → course → lesson → revoke workflow', async () => {
    const email = normalizeEmail(`enroll-${Date.now()}@example.test`)
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Enroll',
        lastName: 'Test',
        email,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })

    const cookie = await mintStudentSessionCookie(payload, { id: student.id, email })

    const emptyLib = await libraryGET(
      new Request('http://localhost:3000/api/academy/v1/me/library?locale=en', {
        headers: { cookie },
      }),
    )
    expect(emptyLib.status).toBe(200)
    const emptyBody = (await emptyLib.json()) as { library: unknown[] }
    expect(emptyBody.library.length).toBe(0)

    const denied = await courseAccessGET(
      new Request('http://localhost:3000/api/academy/v1/me/courses/bachata-lady-style', {
        headers: { cookie },
      }),
      { params: Promise.resolve({ slug: 'bachata-lady-style' }) },
    )
    expect(denied.status).toBe(403)

    const course = await payload.find({
      collection: COURSES_COLLECTION,
      where: { slug: { equals: 'bachata-lady-style' } },
      limit: 1,
      overrideAccess: true,
    })
    const courseId = course.docs[0]?.id
    expect(courseId).toBeTruthy()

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

    const lib = await libraryGET(
      new Request('http://localhost:3000/api/academy/v1/me/library?locale=en', { headers: { cookie } }),
    )
    expect(lib.status).toBe(200)
    const libBody = (await lib.json()) as {
      library: { course: { slug: string; durationCompleteness: string } }[]
    }
    const row = libBody.library.find((x) => x.course.slug === 'bachata-lady-style') as
      | { course: { slug: string; durationCompleteness: string; totalDurationSeconds?: number } }
      | undefined
    expect(row).toBeTruthy()
    // After Bunny catalog sync, all ten lessons have durations → verified.
    expect(row!.course.durationCompleteness).toBe('verified')
    expect(row!.course.totalDurationSeconds).toBe(10714)

    const allowed = await courseAccessGET(
      new Request('http://localhost:3000/api/academy/v1/me/courses/bachata-lady-style?locale=en', {
        headers: { cookie },
      }),
      { params: Promise.resolve({ slug: 'bachata-lady-style' }) },
    )
    expect(allowed.status).toBe(200)
    const allowedBody = (await allowed.json()) as { lessons: { id: number }[] }
    const lessonId = allowedBody.lessons[0]?.id
    expect(lessonId).toBeTruthy()

    const lessonRes = await lessonAccessGET(
      new Request(`http://localhost:3000/api/academy/v1/me/lessons/${lessonId}?locale=en`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: String(lessonId) }) },
    )
    expect(lessonRes.status).toBe(200)
    const lessonBody = (await lessonRes.json()) as Record<string, unknown>
    expect(lessonBody).not.toHaveProperty('bunnyVideoId')
    const lessonMeta = lessonBody.lesson as { playable: boolean; videoConfigured: boolean }
    expect(lessonMeta.playable).toBe(lessonMeta.videoConfigured)
    expect(lessonBody.playable).toBe(lessonMeta.videoConfigured)

    const enrollments = await payload.find({
      collection: ENROLLMENTS_COLLECTION,
      where: { student: { equals: student.id } },
      overrideAccess: true,
    })
    const enrollmentId = enrollments.docs[0].id

    await payload.update({
      collection: ENROLLMENTS_COLLECTION,
      id: enrollmentId,
      data: { status: 'revoked', revocationReason: 'test revoke' },
      overrideAccess: true,
      user: staffUser,
    })

    const afterRevoke = await courseAccessGET(
      new Request('http://localhost:3000/api/academy/v1/me/courses/bachata-lady-style', {
        headers: { cookie },
      }),
      { params: Promise.resolve({ slug: 'bachata-lady-style' }) },
    )
    expect(afterRevoke.status).toBe(403)
  })

  it('prevents duplicate active grants', async () => {
    const email = normalizeEmail(`dup-${Date.now()}@example.test`)
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Dup',
        lastName: 'Test',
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

    await payload.create({
      collection: ENROLLMENTS_COLLECTION,
      data: {
        student: student.id,
        course: course.docs[0].id,
        source: 'manual',
        startsAt: new Date().toISOString(),
        status: 'active',
      },
      overrideAccess: true,
      user: staffUser,
    })

    await expect(
      payload.create({
        collection: ENROLLMENTS_COLLECTION,
        data: {
          student: student.id,
          course: course.docs[0].id,
          source: 'manual',
          startsAt: new Date().toISOString(),
          status: 'active',
        },
        overrideAccess: true,
        user: staffUser,
      }),
    ).rejects.toThrow()
  })
})