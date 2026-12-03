import path from 'node:path'

import { test, expect } from '@playwright/test'

import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'

const screenshotDir = path.join('test-results', 'screenshots', 'academy-os')

test.describe('SEHAM Academy OS (E2E)', () => {
  test.beforeAll(async () => {
    await seedTestUser()
  })

  test.afterAll(async () => {
    await cleanupTestUser()
  })

  test('unauthenticated user is redirected to OS login', async ({ page, baseURL }) => {
    await page.goto(`${baseURL}/os`)
    await expect(page).toHaveURL(new RegExp(`${baseURL}/os/login`))
  })

  test('student API session cannot open OS console HTML', async ({ page, baseURL }) => {
    const serverURL = baseURL!
    const email = `os-deny-${Date.now()}@example.test`
    const password = 'SehamTest2026!'

    await page.request.post(`${serverURL}/api/academy/v1/auth/register`, {
      headers: { origin: serverURL, 'Content-Type': 'application/json' },
      data: { firstName: 'OS', lastName: 'Deny', email, password },
    })
    await page.request.post(`${serverURL}/api/academy/v1/auth/login`, {
      headers: { origin: serverURL, 'Content-Type': 'application/json' },
      data: { email, password },
    })

    await page.goto(`${serverURL}/os`)
    await expect(page).toHaveURL(new RegExp(`${serverURL}/os/login`))
  })

  test('admin can sign in and browse core modules', async ({ page, baseURL }) => {
    const serverURL = baseURL!
    await page.goto(`${serverURL}/os/login`)
    await page.fill('input[name="email"]', testUser.email)
    await page.fill('input[name="password"]', testUser.password)
    await page.click('button[type="submit"]')
    await page.waitForURL(`${serverURL}/os`)

    await expect(page.locator('.os-metric, .os-welcome__title').first()).toBeVisible({ timeout: 15000 })
    await page.screenshot({ path: path.join(screenshotDir, 'overview.png'), fullPage: true })

    const routes = [
      '/os/students',
      '/os/courses',
      '/os/lessons',
      '/os/enrollments',
      '/os/orders',
      '/os/payments',
      '/os/refunds',
      '/os/reports',
      '/os/settings',
      '/os/settings?section=integrations',
      '/os/integrations',
      '/os/notifications',
      '/os/admins',
      '/os/activity',
      '/os/gifts',
      '/os/gifts/products',
    ]

    for (const route of routes) {
      await page.goto(`${serverURL}${route}`)
      await expect(page.locator('.os-workspace')).toBeVisible()
    }

    await page.goto(`${serverURL}/os`)
    await page.locator('.os-account__trigger').click()
    await page.click('button:has-text("خروج"), button:has-text("Sign out")')
    await page.waitForURL(new RegExp(`${serverURL}/os/login`))
  })
})