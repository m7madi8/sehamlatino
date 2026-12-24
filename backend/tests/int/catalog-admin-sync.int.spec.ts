// @vitest-environment node
import config from '@/payload.config'
import { GET as listCourses } from '@/server/academy-v1/routes/courses'
import { GET as courseBySlug } from '@/server/academy-v1/routes/courses/[slug]'
import { GET as libraryGET } from '@/server/academy-v1/routes/me/library'
import { GET as courseAccessGET } from '@/server/academy-v1/routes/me/courses/[slug]'
import {
  COURSES_COLLECTION,
  ENROLLMENTS_COLLECTION,
  STUDENTS_COLLECTION,
} from '@/lib/constants'
import { normalizeEmail } from '@/lib/normalize-email'
import { getPayload, type Payload } from 'payload'
import { mintStudentSessionCookie } from '../helpers/student-session-cookie'

import { describe, it, beforeAll, expect } from 'vitest'

let payload: Payload
let staffUser: { id: number; collection: 'users'; role: 'owner' }

describe('Catalog ↔ admin synchronization (Phase 08A closure)', { timeout: 120_000 }, () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const admin = await payload.create({
      collection: 'users',
      data: {
        email: `sync-admin-${Date.now()}@test.seham`,
        password: 'SehamAdminTest2026!',
        role: 'owner',
      },
      overrideAccess: true,
    })
    staffUser = { id: admin.id, collection: 'users', role: 'owner' }
  })

  it('public list tracks create, price, locale, archive, and enrollments', async () => {
    const slug = `sync-course-${Date.now()}`

    const created = await payload.create({
      collection: COURSES_COLLECTION,
      locale: 'ar',
      data: {
        slug,
        title: 'عنوان عربي أولي',
        shortDescription: 'وصف عربي',
        status: 'published',
        visibility: 'public',
        purchasable: false,
        pricing: [
          { currency: 'ILS', amountMinor: 10000, enabled: true, acceptedForPayment: false },
        ],
        accessDuration: { kind: 'calendar_months', value: 6 },
      },
      overrideAccess: true,
      user: staffUser,
    })

    let list = await listCourses(new Request('http://localhost/api/academy/v1/courses?locale=ar'))
    expect(list.status).toBe(200)
    let listBody = (await list.json()) as { courses: { slug: string; title: string }[] }
    expect(listBody.courses.some((c) => c.slug === slug)).toBe(true)

    await payload.update({
      collection: COURSES_COLLECTION,
      id: created.id,
      data: {
        pricing: [
          { currency: 'ILS', amountMinor: 55000, enabled: true, acceptedForPayment: false },
        ],
      },
      overrideAccess: true,
      user: staffUser,
    })

    const detailAr = await courseBySlug(
      new Request(`http://localhost/api/academy/v1/courses/${slug}?locale=ar`),
      { params: Promise.resolve({ slug }) },
    )
    const arBody = (await detailAr.json()) as {
      course: { title: string; displayPrices: { amountMinor: number }[] }
    }
    expect(arBody.course.title).toBe('عنوان عربي أولي')
    expect(arBody.course.displayPrices.find((p) => p.amountMinor === 55000)).toBeTruthy()

    await payload.update({
      collection: COURSES_COLLECTION,
      id: created.id,
      locale: 'en',
      data: { title: 'English sync title', shortDescription: 'EN description' },
      overrideAccess: true,
      user: staffUser,
    })

    const detailEn = await courseBySlug(
      new Request(`http://localhost/api/academy/v1/courses/${slug}?locale=en`),
      { params: Promise.resolve({ slug }) },
    )
    const enBody = (await detailEn.json()) as { course: { title: string } }
    expect(enBody.course.title).toBe('English sync title')

    const email = normalizeEmail(`sync-student-${Date.now()}@example.test`)
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Sync',
        lastName: 'Student',
        email,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const cookie = await mintStudentSessionCookie(payload, { id: student.id, email })

    await payload.create({
      collection: ENROLLMENTS_COLLECTION,
      data: {
        student: student.id,
        course: created.id,
        source: 'manual',
        startsAt: new Date().toISOString(),
        status: 'active',
      },
      overrideAccess: true,
      user: staffUser,
    })

    const lib = await libraryGET(
      new Request('http://localhost/api/academy/v1/me/library?locale=en', { headers: { cookie } }),
    )
    const libBody = (await lib.json()) as { library: { course: { slug: string } }[] }
    expect(libBody.library.some((r) => r.course.slug === slug)).toBe(true)

    const access = await courseAccessGET(
      new Request(`http://localhost/api/academy/v1/me/courses/${slug}`, { headers: { cookie } }),
      { params: Promise.resolve({ slug }) },
    )
    expect(access.status).toBe(200)

    const enrollments = await payload.find({
      collection: ENROLLMENTS_COLLECTION,
      where: { student: { equals: student.id } },
      limit: 1,
      overrideAccess: true,
    })
    await payload.update({
      collection: ENROLLMENTS_COLLECTION,
      id: enrollments.docs[0]!.id,
      data: { status: 'revoked', revocationReason: 'sync test' },
      overrideAccess: true,
      user: staffUser,
    })

    const denied = await courseAccessGET(
      new Request(`http://localhost/api/academy/v1/me/courses/${slug}`, { headers: { cookie } }),
      { params: Promise.resolve({ slug }) },
    )
    expect(denied.status).toBe(403)

    await payload.update({
      collection: COURSES_COLLECTION,
      id: created.id,
      data: { status: 'archived' },
      overrideAccess: true,
      user: staffUser,
    })

    list = await listCourses(new Request('http://localhost/api/academy/v1/courses?locale=en'))
    listBody = (await list.json()) as { courses: { slug: string; title: string }[] }
    expect(listBody.courses.some((c) => c.slug === slug)).toBe(false)
  })
})