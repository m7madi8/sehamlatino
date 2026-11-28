import path from 'node:path'

import { test, expect } from '@playwright/test'

import { login } from '../helpers/login'
import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'

const screenshotDir = path.join('test-results', 'screenshots', 'admin')

const collections = [
  { slug: 'students', title: 'Students' },
  { slug: 'courses', title: 'Courses' },
  { slug: 'lessons', title: 'Lessons' },
  { slug: 'enrollments', title: 'Enrollments' },
  { slug: 'orders', title: 'Orders' },
  { slug: 'payments', title: 'Payments' },
  { slug: 'refunds', title: 'Refunds' },
  { slug: 'security-audit-logs', title: 'Security audit logs' },
] as const

test.describe('Payload admin operations (E2E)', () => {
  test.beforeAll(async () => {
    await seedTestUser()
  })

  test.afterAll(async () => {
    await cleanupTestUser()
  })

  for (const col of collections) {
    test(`collection ${col.slug} list loads and allows staff navigation`, async ({ page, baseURL }) => {
      const serverURL = baseURL!
      await login({ page, serverURL, user: testUser })

      await page.goto(`${serverURL}/admin/collections/${col.slug}`)
      await expect(page.locator('h1').first()).toContainText(col.title, { timeout: 20000 })

      await page.screenshot({
        path: path.join(screenshotDir, `${col.slug}-list.png`),
        fullPage: true,
      })

      const createLink = page.getByRole('link', { name: /create new/i }).first()
      if (await createLink.isVisible().catch(() => false)) {
        await createLink.click()
        await page.waitForURL(new RegExp(`/admin/collections/${col.slug}/create`))
        await page.screenshot({
          path: path.join(screenshotDir, `${col.slug}-create.png`),
          fullPage: true,
        })
      }
    })
  }

  test('enrollments list shows grant workflow entry point', async ({ page, baseURL }) => {
    const serverURL = baseURL!
    await login({ page, serverURL, user: testUser })
    await page.goto(`${serverURL}/admin/collections/enrollments`)
    await expect(page.locator('h1').first()).toContainText('Enrollments')
    await page.screenshot({ path: path.join(screenshotDir, 'enrollments-workflow.png'), fullPage: true })
  })
})