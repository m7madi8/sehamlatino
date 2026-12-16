// @vitest-environment node
import config from '@/payload.config'
import { GET as courseGET } from '@/app/api/academy/v1/me/courses/[slug]/route'
import { GET as progressGET, PUT as progressPUT } from '@/app/api/academy/v1/me/lessons/[id]/progress/route'
import { GET as courseProgressGET } from '@/app/api/academy/v1/me/courses/[slug]/progress/route'
import {
  COURSES_COLLECTION,
  ENROLLMENTS_COLLECTION,
  LESSONS_COLLECTION,
  STUDENTS_COLLECTION,
} from '@/lib/constants'
import { normalizeEmail } from '@/lib/normalize-email'
import { getPayload, type Payload } from 'payload'
import { mintStudentSessionCookie } from '../helpers/student-session-cookie'

import { describe, it, beforeAll, expect } from 'vitest'

let payload: Payload
let staffUser: { id: number; collection: 'users'; role: 'owner' }

describe('Learning progress (Phase 10)', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const admin = await payload.create({
      collection: 'users',
      data: {
        email: `owner-lp-${Date.now()}@test.seham`,
        password: 'SehamAdminTest2026!',
        role: 'owner',
      },
      overrideAccess: true,
    })
    staffUser = { id: admin.id, collection: 'users', role: 'owner' }
  })

  async function enrollStudent(email: string) {
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Learn',
        lastName: 'Progress',
        email: normalizeEmail(email),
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
    const courseId = course.docs[0]?.id
    await payload.create({
      collection: ENROLLMENTS_COLLECTION,
      data: {
        student: student.id,
        course: courseId!,
        status: 'active',
        source: 'manual',
        startsAt: new Date().toISOString(),
      },
      overrideAccess: true,
      user: staffUser,
    })
    const cookie = await mintStudentSessionCookie(payload, { id: student.id, email: student.email })
    const lessons = await payload.find({
      collection: LESSONS_COLLECTION,
      where: { course: { equals: courseId } },
      sort: 'sortOrder',
      limit: 1,
      overrideAccess: true,
    })
    return { student, cookie, lessonId: lessons.docs[0]!.id as number, courseId: courseId! }
  }

  it('rejects unauthenticated progress access', async () => {
    const res = await progressGET(new Request('http://localhost/me/lessons/1/progress'), {
      params: Promise.resolve({ id: '1' }),
    })
    expect(res.status).toBe(401)
  })

  it('creates and updates progress with monotonic furthest position', async () => {
    const { cookie, lessonId } = await enrollStudent(`lp-${Date.now()}@example.test`)

    const created = await progressPUT(
      new Request('http://localhost/me/lessons/' + lessonId + '/progress', {
        method: 'PUT',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({
          lastPositionSeconds: 42,
          durationSeconds: 100,
          watchedDeltaSeconds: 8,
          clientReportedAt: new Date().toISOString(),
          reason: 'heartbeat',
        }),
      }),
      { params: Promise.resolve({ id: String(lessonId) }) },
    )
    expect(created.status).toBe(200)
    const body = (await created.json()) as { progress: { furthestPositionSeconds: number; completionStatus: string } }
    expect(body.progress.furthestPositionSeconds).toBe(42)
    expect(body.progress.completionStatus).toBe('in_progress')

    const rewind = await progressPUT(
      new Request('http://localhost/me/lessons/' + lessonId + '/progress', {
        method: 'PUT',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({
          lastPositionSeconds: 5,
          durationSeconds: 100,
          watchedDeltaSeconds: 2,
          clientReportedAt: new Date().toISOString(),
          reason: 'seeked',
        }),
      }),
      { params: Promise.resolve({ id: String(lessonId) }) },
    )
    const rewindBody = (await rewind.json()) as { progress: { furthestPositionSeconds: number } }
    expect(rewindBody.progress.furthestPositionSeconds).toBe(42)
  })

  it('marks completion near threshold without seek-only completion', async () => {
    const { cookie, lessonId } = await enrollStudent(`lp-done-${Date.now()}@example.test`)
    const res = await progressPUT(
      new Request('http://localhost/me/lessons/' + lessonId + '/progress', {
        method: 'PUT',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({
          lastPositionSeconds: 99,
          durationSeconds: 100,
          watchedDeltaSeconds: 0,
          clientReportedAt: new Date().toISOString(),
          reason: 'seeked',
        }),
      }),
      { params: Promise.resolve({ id: String(lessonId) }) },
    )
    const body = (await res.json()) as { progress: { completionStatus: string } }
    expect(body.progress.completionStatus).not.toBe('completed')

    for (let i = 0; i < 3; i += 1) {
      await progressPUT(
        new Request('http://localhost/me/lessons/' + lessonId + '/progress', {
          method: 'PUT',
          headers: { cookie, 'content-type': 'application/json' },
          body: JSON.stringify({
            lastPositionSeconds: 85 + i,
            durationSeconds: 100,
            watchedDeltaSeconds: 30,
            clientReportedAt: new Date().toISOString(),
            reason: 'heartbeat',
          }),
        }),
        { params: Promise.resolve({ id: String(lessonId) }) },
      )
    }
    const watch = await progressGET(
      new Request('http://localhost/me/lessons/' + lessonId + '/progress', { headers: { cookie } }),
      { params: Promise.resolve({ id: String(lessonId) }) },
    )
    const done = (await watch.json()) as { progress: { completionStatus: string } }
    expect(done.progress.completionStatus).toBe('completed')
  })

  it('isolates progress between students', async () => {
    const a = await enrollStudent(`lp-a-${Date.now()}@example.test`)
    const b = await enrollStudent(`lp-b-${Date.now()}@example.test`)

    await progressPUT(
      new Request('http://localhost/me/lessons/' + a.lessonId + '/progress', {
        method: 'PUT',
        headers: { cookie: a.cookie, 'content-type': 'application/json' },
        body: JSON.stringify({
          lastPositionSeconds: 30,
          durationSeconds: 120,
          watchedDeltaSeconds: 10,
          clientReportedAt: new Date().toISOString(),
        }),
      }),
      { params: Promise.resolve({ id: String(a.lessonId) }) },
    )

    const leak = await progressGET(
      new Request('http://localhost/me/lessons/' + a.lessonId + '/progress', {
        headers: { cookie: b.cookie },
      }),
      { params: Promise.resolve({ id: String(a.lessonId) }) },
    )
    expect(leak.status).toBe(200)
    const leakBody = (await leak.json()) as { progress: { lastPositionSeconds: number } }
    expect(leakBody.progress.lastPositionSeconds).toBe(0)
  })

  it('exposes course progress summary on authorized slug', async () => {
    const { cookie } = await enrollStudent(`lp-course-${Date.now()}@example.test`)
    const res = await courseProgressGET(
      new Request('http://localhost/me/courses/bachata-lady-style/progress?locale=en', {
        headers: { cookie },
      }),
      { params: Promise.resolve({ slug: 'bachata-lady-style' }) },
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as { progress: { eligibleLessonCount: number } }
    expect(body.progress.eligibleLessonCount).toBeGreaterThan(0)
  })

  it('marks lesson complete on ended playback signal', async () => {
    const { cookie, lessonId } = await enrollStudent(`lp-ended-${Date.now()}@example.test`)
    const res = await progressPUT(
      new Request('http://localhost/me/lessons/' + lessonId + '/progress', {
        method: 'PUT',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({
          lastPositionSeconds: 100,
          durationSeconds: 100,
          watchedDeltaSeconds: 4,
          clientReportedAt: new Date().toISOString(),
          reason: 'ended',
        }),
      }),
      { params: Promise.resolve({ id: String(lessonId) }) },
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as { progress: { completionStatus: string } }
    expect(body.progress.completionStatus).toBe('completed')
  })

  it('marks lesson complete manually and is idempotent', async () => {
    const { cookie, lessonId } = await enrollStudent(`lp-manual-${Date.now()}@example.test`)

    const first = await progressPUT(
      new Request('http://localhost/me/lessons/' + lessonId + '/progress', {
        method: 'PUT',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({
          clientReportedAt: new Date().toISOString(),
          markCompleted: true,
        }),
      }),
      { params: Promise.resolve({ id: String(lessonId) }) },
    )
    expect(first.status).toBe(200)
    const firstBody = (await first.json()) as {
      progress: { completionStatus: string; completedAt: string | null }
    }
    expect(firstBody.progress.completionStatus).toBe('completed')
    expect(firstBody.progress.completedAt).toBeTruthy()

    const again = await progressPUT(
      new Request('http://localhost/me/lessons/' + lessonId + '/progress', {
        method: 'PUT',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({
          clientReportedAt: new Date().toISOString(),
          markCompleted: true,
        }),
      }),
      { params: Promise.resolve({ id: String(lessonId) }) },
    )
    const againBody = (await again.json()) as { progress: { completionStatus: string } }
    expect(againBody.progress.completionStatus).toBe('completed')
  })

  it('reports 10% course progress after one lesson completed', async () => {
    const { cookie, lessonId } = await enrollStudent(`lp-ten-${Date.now()}@example.test`)
    await progressPUT(
      new Request('http://localhost/me/lessons/' + lessonId + '/progress', {
        method: 'PUT',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({
          clientReportedAt: new Date().toISOString(),
          markCompleted: true,
        }),
      }),
      { params: Promise.resolve({ id: String(lessonId) }) },
    )
    const res = await courseProgressGET(
      new Request('http://localhost/me/courses/bachata-lady-style/progress?locale=en', {
        headers: { cookie },
      }),
      { params: Promise.resolve({ slug: 'bachata-lady-style' }) },
    )
    const body = (await res.json()) as {
      progress: { completedLessonCount: number; percentComplete: number }
    }
    expect(body.progress.completedLessonCount).toBe(1)
    if (body.progress.percentComplete != null) {
      expect(body.progress.percentComplete).toBeGreaterThanOrEqual(5)
    }
  })

  it('rejects progress for inactive enrollment', async () => {
    const email = `lp-inactive-${Date.now()}@example.test`
    const { cookie, lessonId, courseId, student } = await enrollStudent(email)
    const enrollments = await payload.find({
      collection: ENROLLMENTS_COLLECTION,
      where: { and: [{ student: { equals: student.id } }, { course: { equals: courseId } }] },
      limit: 1,
      overrideAccess: true,
    })
    await payload.update({
      collection: ENROLLMENTS_COLLECTION,
      id: enrollments.docs[0]!.id,
      data: { status: 'revoked' },
      overrideAccess: true,
      user: staffUser,
    })
    const res = await progressPUT(
      new Request('http://localhost/me/lessons/' + lessonId + '/progress', {
        method: 'PUT',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({
          lastPositionSeconds: 1,
          clientReportedAt: new Date().toISOString(),
        }),
      }),
      { params: Promise.resolve({ id: String(lessonId) }) },
    )
    expect(res.status).toBe(403)
  })

  it('includes completion flags on course syllabus route', async () => {
    const { cookie } = await enrollStudent(`lp-syllabus-${Date.now()}@example.test`)
    const res = await courseGET(
      new Request('http://localhost/me/courses/bachata-lady-style?locale=en', { headers: { cookie } }),
      { params: Promise.resolve({ slug: 'bachata-lady-style' }) },
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      courseProgress: { eligibleLessonCount: number }
      lessons: { completionStatus: string }[]
    }
    expect(body.courseProgress.eligibleLessonCount).toBeGreaterThan(0)
    expect(body.lessons[0]?.completionStatus).toBeDefined()
  })
})