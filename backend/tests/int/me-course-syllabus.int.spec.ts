// @vitest-environment node
import config from '@/payload.config'
import { GET as publicSyllabusGET } from '@/server/academy-v1/routes/courses/[slug]/syllabus'
import { GET as mySyllabusGET } from '@/server/academy-v1/routes/me/courses/[slug]/syllabus'
import {
  COURSES_COLLECTION,
  ENROLLMENTS_COLLECTION,
  STUDENTS_COLLECTION,
} from '@/lib/constants'
import { normalizeEmail } from '@/lib/normalize-email'
import type { Course } from '@/payload-types'
import { getPayload, type Payload } from 'payload'
import { mintStudentSessionCookie } from '../helpers/student-session-cookie'

import { beforeAll, describe, expect, it } from 'vitest'

let payload: Payload
let staffUser: { id: number; collection: 'users'; role: 'owner' }

async function createStudent(label: string) {
  const email = normalizeEmail(`${label}-${Date.now()}@example.test`)
  const student = await payload.create({
    collection: STUDENTS_COLLECTION,
    data: {
      firstName: 'Syllabus',
      lastName: label,
      email,
      password: 'SehamTest2026!',
      accountStatus: 'active',
    },
    overrideAccess: true,
  })
  const cookie = await mintStudentSessionCookie(payload, { id: student.id, email })
  return { student, cookie }
}

async function createCourse(input: {
  slug: string
  visibility: 'public' | 'private'
}): Promise<Course> {
  const created = await payload.create({
    collection: COURSES_COLLECTION,
    data: {
      slug: input.slug,
      title: `Course ${input.slug}`,
      status: 'published',
      visibility: input.visibility,
      purchasable: false,
      commercialReady: false,
      pricing: [{ currency: 'USD', amountMinor: 33500, enabled: true, acceptedForPayment: false }],
      accessDuration: { kind: 'calendar_months', value: 12 },
    },
    locale: 'en',
    overrideAccess: true,
    user: staffUser,
  })
  return created as Course
}

describe('Protected course syllabus', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const admin = await payload.create({
      collection: 'users',
      data: {
        email: `owner-syllabus-${Date.now()}@test.seham`,
        password: 'SehamAdminTest2026!',
        role: 'owner',
      },
      overrideAccess: true,
    })
    staffUser = { id: admin.id, collection: 'users', role: 'owner' }
  })

  it('returns public syllabus for a public course without auth', async () => {
    const slug = `pub-syl-${Date.now()}`
    await createCourse({ slug, visibility: 'public' })

    const res = await publicSyllabusGET(
      new Request(`http://localhost/api/academy/v1/courses/${slug}/syllabus?locale=en`),
      { params: Promise.resolve({ slug }) },
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as { slug: string; lessons: unknown[] }
    expect(body.slug).toBe(slug)
    expect(Array.isArray(body.lessons)).toBe(true)
  })

  it('hides private course from public syllabus', async () => {
    const slug = `priv-syl-${Date.now()}`
    await createCourse({ slug, visibility: 'private' })

    const res = await publicSyllabusGET(
      new Request(`http://localhost/api/academy/v1/courses/${slug}/syllabus?locale=en`),
      { params: Promise.resolve({ slug }) },
    )
    expect(res.status).toBe(404)
    expect(((await res.json()) as { code?: string }).code).toBe('not_found')
  })

  it('rejects unauthenticated access to protected syllabus', async () => {
    const res = await mySyllabusGET(
      new Request('http://localhost/api/academy/v1/me/courses/bachata-lady-style/syllabus?locale=en'),
      { params: Promise.resolve({ slug: 'bachata-lady-style' }) },
    )
    expect(res.status).toBe(401)
  })

  it('rejects authenticated student without enrollment', async () => {
    const slug = `priv-noenroll-${Date.now()}`
    await createCourse({ slug, visibility: 'private' })
    const { cookie } = await createStudent('no-enroll')

    const res = await mySyllabusGET(
      new Request(`http://localhost/api/academy/v1/me/courses/${slug}/syllabus?locale=en`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ slug }) },
    )
    expect(res.status).toBe(403)
    expect(((await res.json()) as { code?: string }).code).toBe('enrollment_required')
  })

  it('returns protected syllabus for enrolled student on private course', async () => {
    const slug = `priv-ok-${Date.now()}`
    const course = await createCourse({ slug, visibility: 'private' })
    const { student, cookie } = await createStudent('enrolled')

    await payload.create({
      collection: ENROLLMENTS_COLLECTION,
      data: {
        student: student.id,
        course: course.id,
        source: 'manual',
        startsAt: new Date().toISOString(),
        status: 'active',
      },
      overrideAccess: true,
      user: staffUser,
    })

    const res = await mySyllabusGET(
      new Request(`http://localhost/api/academy/v1/me/courses/${slug}/syllabus?locale=en`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ slug }) },
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as { slug: string; lessons: { id: number }[] }
    expect(body.slug).toBe(slug)
    expect(body.lessons.length).toBeGreaterThanOrEqual(0)
  })
})