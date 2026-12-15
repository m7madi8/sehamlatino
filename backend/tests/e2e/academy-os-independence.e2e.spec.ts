import path from 'node:path'

import { test, expect } from '@playwright/test'

import { login } from '../helpers/login'
import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'

const screenshotDir = path.join('test-results', 'screenshots', 'academy-os-independence')

test.describe('Academy OS owner journey (Phase 09.5)', () => {
  test.beforeAll(async () => {
    await seedTestUser()
  })

  test.afterAll(async () => {
    await cleanupTestUser()
  })

  test('daily operations without Payload admin', async ({ page, baseURL }) => {
    test.setTimeout(180_000)
    const serverURL = baseURL!

    await login({ page, serverURL, user: testUser })
    await page.goto(`${serverURL}/os`)
    await page.screenshot({ path: path.join(screenshotDir, 'overview.png'), fullPage: true })

    await page.goto(`${serverURL}/os/courses`)
    const courseLink = page.locator('a[href*="/os/courses/"][href$="/edit"]').first()
    await expect(courseLink).toBeVisible({ timeout: 30_000 })
    await courseLink.click()
    await expect(page).toHaveURL(/\/os\/courses\/\d+\/edit/)
    await page.screenshot({ path: path.join(screenshotDir, 'course-editor.png'), fullPage: true })

    const lessonsTab = page.getByRole('tab', { name: /Lessons|الدروس/ })
    await lessonsTab.click()
    await expect(lessonsTab).toHaveAttribute('aria-selected', 'true')
    await page.screenshot({ path: path.join(screenshotDir, 'course-lessons-tab.png'), fullPage: true })

    await page.goto(`${serverURL}/os/lessons`)
    await page.screenshot({ path: path.join(screenshotDir, 'lessons.png'), fullPage: true })
    const lesson = page.getByRole('link').filter({ hasText: /1\./ }).first()
    if (await lesson.isVisible().catch(() => false)) {
      await lesson.click()
      await expect(page).toHaveURL(/\/os\/lessons\/\d+\/edit/)
      await page.screenshot({ path: path.join(screenshotDir, 'lesson-editor.png'), fullPage: true })
    }

    await page.goto(`${serverURL}/os/students`)
    await page.screenshot({ path: path.join(screenshotDir, 'students.png'), fullPage: true })

    await page.goto(`${serverURL}/os/enrollments`)
    await page.screenshot({ path: path.join(screenshotDir, 'enrollments.png'), fullPage: true })

    await page.goto(`${serverURL}/os/settings`)
    await page.screenshot({ path: path.join(screenshotDir, 'settings.png'), fullPage: true })

    await page.goto(`${serverURL}/os/activity`)
    await expect(page).toHaveURL(/\/os\/admins/)
    await expect(page.locator('.os-workspace')).toBeVisible()
    await page.screenshot({ path: path.join(screenshotDir, 'activity.png'), fullPage: true })

    await page.goto(`${serverURL}/os/courses/new`)
    await expect(page.getByTestId('course-slug')).toBeVisible()
    await page.screenshot({ path: path.join(screenshotDir, 'course-new.png'), fullPage: true })
  })
})