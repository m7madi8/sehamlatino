import { test, expect, Page } from '@playwright/test'
import { login } from '../helpers/login'
import { seedTestUser, cleanupTestUser, testUser } from '../helpers/seedUser'

test.describe('Admin Panel', () => {
  let page: Page

  test.beforeAll(async ({ browser }, testInfo) => {
    await seedTestUser()

    const context = await browser.newContext()
    page = await context.newPage()

    await login({ page, serverURL: process.env.SERVER_URL ?? 'http://127.0.0.1:3199', user: testUser })
  })

  test.afterAll(async () => {
    await cleanupTestUser()
  })

  test('can navigate to dashboard', async ({ baseURL }) => {
    const adminBase = baseURL ?? 'http://127.0.0.1:3199'
    await page.goto(`${adminBase}/admin`)
    await expect(page).toHaveURL(`${adminBase}/admin`)
    const dashboardArtifact = page.locator('span[title="Dashboard"]').first()
    await expect(dashboardArtifact).toBeVisible()
  })

  test('can navigate to list view', async ({ baseURL }) => {
    const adminBase = baseURL ?? 'http://127.0.0.1:3199'
    await page.goto(`${adminBase}/admin/collections/users`)
    await expect(page).toHaveURL(/\/admin\/collections\/users/)
    await expect(page.locator('h1').first()).toContainText(/users/i, { timeout: 20000 })
  })

  test('can navigate to edit view', async ({ baseURL }) => {
    const adminBase = baseURL ?? 'http://127.0.0.1:3199'
    await page.goto(`${adminBase}/admin/collections/users/create`)
    await expect(page).toHaveURL(/\/admin\/collections\/users\/[a-zA-Z0-9-_]+/)
    const editViewArtifact = page.locator('input[name="email"]')
    await expect(editViewArtifact).toBeVisible()
  })
})
