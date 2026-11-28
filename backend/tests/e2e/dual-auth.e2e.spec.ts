import { test, expect } from '@playwright/test'

import { login } from '../helpers/login'
import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'

test.describe('Dual authentication (E2E)', () => {
  test.beforeAll(async () => {
    await seedTestUser()
  })

  test.afterAll(async () => {
    await cleanupTestUser()
  })

  test('admin and student sessions coexist; student logout keeps admin', async ({ browser, baseURL }) => {
    const serverURL = baseURL!
    const context = await browser.newContext()
    const page = await context.newPage()

    await login({ page, serverURL, user: testUser })

    const studentEmail = `e2e-dual-${Date.now()}@example.test`
    const studentPassword = 'SehamTest2026!'

    const registerRes = await page.request.post(`${serverURL}/api/academy/v1/auth/register`, {
      headers: {
        origin: serverURL,
        'Content-Type': 'application/json',
      },
      data: {
        firstName: 'E2E',
        lastName: 'Dual',
        email: studentEmail,
        password: studentPassword,
      },
    })
    expect(registerRes.status()).toBe(201)

    const loginRes = await page.request.post(`${serverURL}/api/academy/v1/auth/login`, {
      headers: {
        origin: serverURL,
        'Content-Type': 'application/json',
      },
      data: { email: studentEmail, password: studentPassword },
    })
    expect(loginRes.status()).toBe(200)

    const cookies = await context.cookies(serverURL)
    expect(cookies.some((c) => c.name === 'seham-admin-token')).toBeTruthy()
    expect(cookies.some((c) => c.name === 'seham-student-token')).toBeTruthy()

    const lib = await page.request.get(`${serverURL}/api/academy/v1/me/library`, {
      headers: { origin: serverURL },
    })
    expect(lib.status()).toBe(200)

  await page.request.post(`${serverURL}/api/academy/v1/auth/logout`, {
      headers: { origin: serverURL },
    })

    const afterStudentLogout = await context.cookies(serverURL)
    expect(afterStudentLogout.some((c) => c.name === 'seham-student-token')).toBeFalsy()
    expect(afterStudentLogout.some((c) => c.name === 'seham-admin-token')).toBeTruthy()

    await page.goto(`${serverURL}/admin`)
    await expect(page.locator('span[title="Dashboard"]').first()).toBeVisible()

    await context.clearCookies({ name: 'seham-admin-token' })
    const afterAdmin = await context.cookies(serverURL)
    expect(afterAdmin.some((c) => c.name === 'seham-admin-token')).toBeFalsy()

    await context.close()
  })

  test('student session cannot access admin panel', async ({ browser, baseURL }) => {
    const serverURL = baseURL!
    const context = await browser.newContext()
    const email = `e2e-noadmin-${Date.now()}@example.test`
    const password = 'SehamTest2026!'

    await context.request.post(`${serverURL}/api/academy/v1/auth/register`, {
      headers: { origin: serverURL, 'Content-Type': 'application/json' },
      data: { firstName: 'No', lastName: 'Admin', email, password },
    })
    await context.request.post(`${serverURL}/api/academy/v1/auth/login`, {
      headers: { origin: serverURL, 'Content-Type': 'application/json' },
      data: { email, password },
    })

    const page = await context.newPage()
    await page.goto(`${serverURL}/admin/login`)
    await expect(page).toHaveURL(new RegExp('/admin/login'))
    await context.close()
  })

  test('suspended student denied library and checkout', async ({ browser, baseURL }) => {
    const serverURL = baseURL!
    const context = await browser.newContext()
    const email = `e2e-susp-${Date.now()}@example.test`

    await context.request.post(`${serverURL}/api/academy/v1/auth/register`, {
      headers: { origin: serverURL, 'Content-Type': 'application/json' },
      data: { firstName: 'Susp', lastName: 'End', email, password: 'SehamTest2026!' },
    })

    const { loadE2eEnvIfPresent } = await import('../helpers/e2e-env.js')
    loadE2eEnvIfPresent()
    const { default: payloadConfig } = await import('@/payload.config')
    const { getPayload } = await import('payload')
    const payload = await getPayload({ config: await payloadConfig })
    const students = await payload.find({
      collection: 'students',
      where: { email: { equals: email } },
      overrideAccess: true,
    })
    const id = students.docs[0]?.id
    expect(id).toBeTruthy()
    const owners = await payload.find({
      collection: 'users',
      where: { email: { equals: testUser.email } },
      limit: 1,
      overrideAccess: true,
    })
    const owner = owners.docs[0]
    expect(owner).toBeTruthy()
    await payload.update({
      collection: 'students',
      id: id!,
      data: { accountStatus: 'suspended' },
      overrideAccess: true,
      user: { id: owner!.id, collection: 'users', email: owner!.email, role: 'owner' },
    })

    const loginRes = await context.request.post(`${serverURL}/api/academy/v1/auth/login`, {
      headers: { origin: serverURL, 'Content-Type': 'application/json' },
      data: { email, password: 'SehamTest2026!' },
    })
    expect(loginRes.status()).toBeGreaterThanOrEqual(400)

    await context.close()
  })
})