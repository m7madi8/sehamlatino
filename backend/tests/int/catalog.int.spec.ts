import config from '@/payload.config'
import { GET as listCourses } from '@/app/api/academy/v1/courses/route'
import { GET as courseBySlug } from '@/app/api/academy/v1/courses/[slug]/route'
import { GET as syllabus } from '@/app/api/academy/v1/courses/[slug]/syllabus/route'
import { COURSES_COLLECTION, LESSONS_COLLECTION } from '@/lib/constants'
import { getPayload, type Payload } from 'payload'

import { describe, it, beforeAll, expect } from 'vitest'

let payload: Payload
let staffUser: { id: number; collection: 'users'; role: 'owner' }

describe('Academy catalog (Phase 04)', () => {
  beforeAll(async () => {
    const payloadConfig = await config
    payload = await getPayload({ config: payloadConfig })
    const admin = await payload.create({
      collection: 'users',
      data: {
        email: `catalog-admin-${Date.now()}@test.seham`,
        password: 'SehamAdminTest2026!',
        role: 'owner',
      },
      overrideAccess: true,
    })
    staffUser = { id: admin.id, collection: 'users', role: 'owner' }
  })

  it('denies guest course creation via Local API', async () => {
    await expect(
      payload.create({
        collection: COURSES_COLLECTION,
        data: {
          slug: `deny-${Date.now()}`,
          title: 'Should Fail',
          status: 'draft',
          visibility: 'private',
          pricing: [],
          accessDuration: { kind: 'calendar_months', value: 12 },
        },
        overrideAccess: false,
        user: undefined,
      }),
    ).rejects.toThrow()
  })

  it('rejects invalid pricing amounts', async () => {
    await expect(
      payload.create({
        collection: COURSES_COLLECTION,
        data: {
          slug: `bad-price-${Date.now()}`,
          title: 'Bad',
          status: 'draft',
          visibility: 'private',
          pricing: [{ currency: 'USD', amountMinor: -1, enabled: true, acceptedForPayment: false }],
          accessDuration: { kind: 'calendar_months', value: 12 },
        },
        overrideAccess: true,
        user: staffUser,
      }),
    ).rejects.toThrow()
  })

  it('does not expose draft courses on public list API', async () => {
    await payload.create({
      collection: COURSES_COLLECTION,
      data: {
        slug: `draft-only-${Date.now()}`,
        title: 'Draft',
        status: 'draft',
        visibility: 'public',
        pricing: [{ currency: 'ILS', amountMinor: 100, enabled: true, acceptedForPayment: false }],
        accessDuration: { kind: 'calendar_months', value: 12 },
      },
      overrideAccess: true,
      user: staffUser,
    })

    const res = await listCourses(new Request('http://localhost:3000/api/academy/v1/courses?locale=en'))
    const body = (await res.json()) as { courses: { slug: string }[] }
    expect(body.courses.some((c) => c.slug.startsWith('draft-only-'))).toBe(false)
  })

  it('returns localized public course when published', async () => {
    const slug = `pub-course-${Date.now()}`
    const course = await payload.create({
      collection: COURSES_COLLECTION,
      locale: 'ar',
      data: {
        slug,
        title: 'عنوان عربي',
        status: 'published',
        visibility: 'public',
        purchasable: false,
        pricing: [
          { currency: 'ILS', amountMinor: 33500, enabled: true, acceptedForPayment: false },
          { currency: 'USD', amountMinor: 11000, enabled: true, acceptedForPayment: false },
        ],
        accessDuration: { kind: 'calendar_months', value: 12 },
      },
      overrideAccess: true,
      user: staffUser,
    })

    await payload.update({
      collection: COURSES_COLLECTION,
      id: course.id,
      locale: 'en',
      data: { title: 'English Title' },
      overrideAccess: true,
      user: staffUser,
    })

    await payload.create({
      collection: LESSONS_COLLECTION,
      locale: 'en',
      data: {
        course: course.id,
        title: 'Lesson One',
        sortOrder: 1,
        status: 'published',
        bunnyVideoId: 'secret-guid-123',
        videoProvider: 'bunny',
      },
      overrideAccess: true,
      user: staffUser,
    })

    const resEn = await courseBySlug(
      new Request(`http://localhost:3000/api/academy/v1/courses/${slug}?locale=en`),
      { params: Promise.resolve({ slug }) },
    )
    expect(resEn.status).toBe(200)
    const enBody = (await resEn.json()) as {
      course: {
        title: string
        displayPrices: { amountMinor: number }[]
        durationCompleteness: string
        totalDurationSeconds: number | null
      }
    }
    expect(enBody.course.title).toBe('English Title')
    expect(enBody.course.displayPrices.find((p) => p.amountMinor === 33500)).toBeTruthy()
    expect(enBody.course.durationCompleteness).toBe('unknown')
    expect(enBody.course.totalDurationSeconds).toBeNull()

    const resSyllabus = await syllabus(
      new Request(`http://localhost:3000/api/academy/v1/courses/${slug}/syllabus?locale=en`),
      { params: Promise.resolve({ slug }) },
    )
    const syllabusBody = (await resSyllabus.json()) as { lessons: Record<string, unknown>[] }
    expect(syllabusBody.lessons[0]).not.toHaveProperty('bunnyVideoId')
    expect(syllabusBody.lessons[0].playable).toBe(
      syllabusBody.lessons[0].videoConfigured === true,
    )
  })

  it('marks coming-soon courses as not purchasable on public API', async () => {
    const slug = `soon-${Date.now()}`
    await payload.create({
      collection: COURSES_COLLECTION,
      data: {
        slug,
        title: 'Soon',
        status: 'coming_soon',
        visibility: 'public',
        purchasable: false,
        pricing: [],
        accessDuration: { kind: 'calendar_months', value: 12 },
      },
      overrideAccess: true,
      user: staffUser,
    })

    const res = await courseBySlug(new Request(`http://localhost:3000/api/academy/v1/courses/${slug}?locale=en`), {
      params: Promise.resolve({ slug }),
    })
    const body = (await res.json()) as { course: { purchasable: boolean; status: string } }
    expect(body.course.status).toBe('coming_soon')
    expect(body.course.purchasable).toBe(false)
  })
})