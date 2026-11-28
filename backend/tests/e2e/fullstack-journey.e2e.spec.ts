import path from 'node:path'

import { test, expect } from '@playwright/test'

import { login } from '../helpers/login'
import { seedTestUser, testUser } from '../helpers/seedUser'
import { loadE2eEnvIfPresent } from '../helpers/e2e-env.js'
import {
  COURSES_COLLECTION,
  ENROLLMENTS_COLLECTION,
  STUDENTS_COLLECTION,
} from '@/lib/constants'
import { normalizeEmail } from '@/lib/normalize-email'

const backendURL =
  process.env.SERVER_URL ?? `http://127.0.0.1:${process.env.E2E_PORT ?? '3199'}`
const password = 'SehamTest2026!'

async function getPayload() {
  loadE2eEnvIfPresent()
  const { default: payloadConfig } = await import('@/payload.config')
  const { getPayload: gp } = await import('payload')
  return gp({ config: await payloadConfig })
}

async function grantCourseAccess(studentId: number) {
  const payload = await getPayload()
  const owners = await payload.find({
    collection: 'users',
    where: { email: { equals: testUser.email } },
    limit: 1,
    overrideAccess: true,
  })
  const owner = owners.docs[0]
  expect(owner).toBeTruthy()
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
      student: studentId,
      course: courseId,
      source: 'manual',
      startsAt: new Date().toISOString(),
      status: 'active',
    },
    overrideAccess: true,
    user: { id: owner!.id, collection: 'users', email: owner!.email, role: 'owner' },
  })
}

async function revokeEnrollment(studentId: number) {
  const payload = await getPayload()
  const owners = await payload.find({
    collection: 'users',
    where: { email: { equals: testUser.email } },
    limit: 1,
    overrideAccess: true,
  })
  const owner = owners.docs[0]!
  const enrollments = await payload.find({
    collection: ENROLLMENTS_COLLECTION,
    where: { student: { equals: studentId } },
    overrideAccess: true,
  })
  const enrollmentId = enrollments.docs[0]?.id
  expect(enrollmentId).toBeTruthy()
  await payload.update({
    collection: ENROLLMENTS_COLLECTION,
    id: enrollmentId!,
    data: { status: 'revoked', revocationReason: 'e2e revoke' },
    overrideAccess: true,
    user: { id: owner.id, collection: 'users', email: owner.email, role: 'owner' },
  })
}

async function suspendStudent(studentId: number) {
  const payload = await getPayload()
  const owners = await payload.find({
    collection: 'users',
    where: { email: { equals: testUser.email } },
    limit: 1,
    overrideAccess: true,
  })
  const owner = owners.docs[0]
  expect(owner).toBeTruthy()
  await payload.update({
    collection: STUDENTS_COLLECTION,
    id: studentId,
    data: { accountStatus: 'suspended' },
    overrideAccess: true,
    user: { id: owner!.id, collection: 'users', email: owner!.email, role: 'owner' },
  })
}

async function registerAndLogin(request: import('@playwright/test').APIRequestContext, site: string, suffix: string) {
  const email = normalizeEmail(`fs-${suffix}-${Date.now()}@example.test`)
  const reg = await request.post(`${site}/api/academy/v1/auth/register`, {
    headers: { origin: site, 'Content-Type': 'application/json' },
    data: { firstName: 'FS', lastName: suffix, email, password, preferredLanguage: suffix === 'ar' ? 'ar' : 'en' },
  })
  expect(reg.status()).toBe(201)
  const loginRes = await request.post(`${site}/api/academy/v1/auth/login`, {
    headers: { origin: site, 'Content-Type': 'application/json' },
    data: { email, password },
  })
  expect(loginRes.status()).toBe(200)
  return email
}

test.describe('Full-stack student journey (static site + API)', () => {
  test.beforeAll(async () => {
    await seedTestUser()
  })

  for (const locale of ['en', 'ar'] as const) {
    const prefix = locale === 'en' ? '/en' : ''
    const accountPath = `${prefix}/account.html`.replace('//', '/')

    test(`critical path (${locale})`, async ({ page, baseURL, browser }) => {
      const site = baseURL!
      const email = await registerAndLogin(page.request, site, locale)

      await page.goto(`${site}${accountPath}`)
      await page.waitForLoadState('networkidle')
      await expect(page.locator('.academy-auth-panel, [data-academy-auth-built]')).toBeVisible({
        timeout: 15000,
      })

      await page.goto(`${site}${prefix}/library.html`)
      await expect(page.locator('[data-academy-library-status], .academy-status')).toBeAttached()

      const libApi = await page.request.get(`${site}/api/academy/v1/me/library`, {
        headers: { origin: site },
      })
      expect(libApi.status()).toBe(200)
      const libBody = (await libApi.json()) as { library: unknown[] }
      expect(libBody.library.length).toBe(0)

      await page.goto(`${site}${prefix}/courses.html`)
      await page.waitForLoadState('networkidle')
      const coursesRes = await page.request.get(`${site}/api/academy/v1/courses?locale=${locale}`)
      expect(coursesRes.status()).toBe(200)
      const catalog = (await coursesRes.json()) as { courses: { slug: string; status: string }[] }
      const flagship = catalog.courses.find((c) => c.slug === 'bachata-lady-style')
      expect(flagship).toBeTruthy()
      await expect(page.locator('[data-academy-courses-published] .product-editorial')).toHaveCount(
        catalog.courses.filter((c) => c.status === 'published').length,
        { timeout: 15000 },
      )
      const soonCount = catalog.courses.filter((c) => c.status === 'coming_soon').length
      if (soonCount) {
        await expect(page.locator('[data-academy-courses-soon] article')).toHaveCount(soonCount)
      }

      const deniedCourse = await page.request.get(
        `${site}/api/academy/v1/me/courses/bachata-lady-style`,
        { headers: { origin: site } },
      )
      expect(deniedCourse.status()).toBe(403)

      await page.goto(`${site}${prefix}/lesson.html?course=bachata-lady-style`)
      await expect(page.locator('.lesson-buttons')).toBeVisible({ timeout: 15000 })

      const payload = await getPayload()
      const students = await payload.find({
        collection: STUDENTS_COLLECTION,
        where: { email: { equals: email } },
        limit: 1,
        overrideAccess: true,
      })
      const studentId = students.docs[0]?.id as number
      expect(studentId).toBeTruthy()
      await grantCourseAccess(studentId)

      await page.goto(`${site}${prefix}/library.html`)
      const libAfter = await page.request.get(`${site}/api/academy/v1/me/library`, {
        headers: { origin: site },
      })
      const afterBody = (await libAfter.json()) as { library: { course: { slug: string } }[] }
      expect(afterBody.library.some((r) => r.course.slug === 'bachata-lady-style')).toBeTruthy()

      const courseAccess = await page.request.get(
        `${site}/api/academy/v1/me/courses/bachata-lady-style`,
        { headers: { origin: site } },
      )
      expect(courseAccess.status()).toBe(200)
      const courseBody = (await courseAccess.json()) as {
        lessons: { id: number; completionStatus: string }[]
        courseProgress: { eligibleLessonCount: number }
      }
      const lessonId = courseBody.lessons[0]?.id
      expect(lessonId).toBeTruthy()
      expect(courseBody.courseProgress.eligibleLessonCount).toBeGreaterThan(0)
      expect(courseBody.lessons[0]?.completionStatus).toBe('not_started')

      const putProgress = await page.request.put(`${site}/api/academy/v1/me/lessons/${lessonId}/progress`, {
        headers: { origin: site, 'Content-Type': 'application/json' },
        data: {
          lastPositionSeconds: 12,
          durationSeconds: 120,
          watchedDeltaSeconds: 8,
          clientReportedAt: new Date().toISOString(),
          reason: 'heartbeat',
        },
      })
      expect(putProgress.status()).toBe(200)
      const progBody = (await putProgress.json()) as { progress: { completionStatus: string } }
      expect(progBody.progress.completionStatus).toBe('in_progress')

      const playback = await page.request.get(`${site}/api/academy/v1/me/lessons/${lessonId}/playback`, {
        headers: { origin: site },
      })
      expect([503, 200]).toContain(playback.status())
      if (playback.status() === 503) {
        const pb = (await playback.json()) as { code?: string }
        expect(pb.code).toMatch(/bunny|video|unavailable|unconfigured/i)
      }

      await revokeEnrollment(studentId)
      const afterRevoke = await page.request.get(
        `${site}/api/academy/v1/me/courses/bachata-lady-style`,
        { headers: { origin: site } },
      )
      expect(afterRevoke.status()).toBe(403)

      await suspendStudent(studentId)
      const susLogin = await page.request.post(`${site}/api/academy/v1/auth/login`, {
        headers: { origin: site, 'Content-Type': 'application/json' },
        data: { email, password },
      })
      expect(susLogin.status()).toBeGreaterThanOrEqual(400)

      await page.request.post(`${site}/api/academy/v1/auth/logout`, { headers: { origin: site } })
      const cookies = await page.context().cookies(site)
      expect(cookies.some((c) => c.name === 'seham-student-token')).toBeFalsy()

      const adminContext = await browser.newContext()
      const adminPage = await adminContext.newPage()
      await login({ page: adminPage, serverURL: backendURL, user: testUser })
      await adminPage.goto(`${backendURL}/admin`)
      await expect(adminPage.locator('span[title="Dashboard"]').first()).toBeVisible()
      await adminContext.close()

      await page.screenshot({
        path: path.join('test-results', 'fullstack', `journey-${locale}.png`),
        fullPage: true,
      })
    })
  }

  test('checkout stays unavailable without payment provider', async ({ page, baseURL }) => {
    const site = baseURL!
    await registerAndLogin(page.request, site, 'checkout')
    await page.goto(`${site}/en/checkout.html`)
    const submit = page.locator('[data-academy-checkout-submit]')
    await expect(submit).toBeVisible()
    await submit.click()
    await expect(page.locator('[data-academy-checkout-status]')).toBeVisible()
    const statusText = await page.locator('[data-academy-checkout-status]').textContent()
    expect(statusText?.length).toBeGreaterThan(0)
  })
})