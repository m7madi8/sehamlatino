import path from 'node:path'

import { test, expect } from '@playwright/test'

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
    const serverURL = baseURL!
    const slug = `os-course-${Date.now()}`

    await page.goto(`${serverURL}/os/login`)
    await page.fill('input[name="email"]', testUser.email)
    await page.fill('input[name="password"]', testUser.password)
    await page.click('button[type="submit"]')
    await page.waitForURL(`${serverURL}/os`)

    await page.goto(`${serverURL}/os/courses/new`)
    await page.click('button:has-text("Overview"), button:has-text("نظرة عامة")')
    await page.fill('input[value=""]', slug).catch(() => {})
    const slugInput = page.locator('.aos-field input').first()
    await slugInput.fill(slug)

    await page.click('button:has-text("Content — Arabic"), button:has-text("المحتوى — عربي")')
    const arTitle = page.locator('.aos-field input').first()
    await arTitle.fill(`كورس ${slug}`)

    await page.click('button:has-text("Content — English"), button:has-text("المحتوى — إنجليزي")')
    const enTitle = page.locator('.aos-field input').first()
    await enTitle.fill(`Course ${slug}`)

    await page.click('button:has-text("Pricing"), button:has-text("الأسعار")')
    await page.click('button:has-text("Pricing"), button:has-text("الأسعار")')
    const priceInput = page.locator('.aos-card input[type="number"]').first()
    await priceInput.fill('9900')
    await page.locator('.aos-card input[type="checkbox"]').first().check()

    await page.click('button:has-text("Publication"), button:has-text("النشر")')
    const pubSelects = page.locator('select')
    await pubSelects.nth(0).selectOption('coming_soon')
    await pubSelects.nth(1).selectOption('public')

    await page.click('button:has-text("Save"), button:has-text("حفظ")')
    await page.waitForURL(new RegExp(`${serverURL}/os/courses/\\d+/edit`), { timeout: 30000 })

    await page.screenshot({ path: path.join(screenshotDir, 'course-editor.png'), fullPage: true })

    await page.click('button:has-text("Lessons"), button:has-text("الدروس")')
    await page.click('a:has-text("New lesson"), a:has-text("درس جديد")')
    await page.fill('.aos-field input', '1')
    const titleInputs = page.locator('.aos-field input')
    await titleInputs.nth(1).fill('درس تجريبي')
    await page.locator('.aos-field input').nth(3).fill('Test lesson')
    await page.click('button:has-text("Save"), button:has-text("حفظ")')
    await page.waitForURL(new RegExp(`${serverURL}/os/lessons/\\d+/edit`), { timeout: 30000 })

    await page.screenshot({ path: path.join(screenshotDir, 'lesson-editor.png'), fullPage: true })

    const catalog = await page.request.get(`${serverURL}/api/academy/v1/courses?locale=en`)
    expect(catalog.status()).toBe(200)
    const body = (await catalog.json()) as { courses: { slug: string }[] }
    expect(body.courses.some((c) => c.slug === slug)).toBeTruthy()

    await page.goto(`${serverURL}/os/settings`)
    await page.screenshot({ path: path.join(screenshotDir, 'settings.png'), fullPage: true })

    await page.goto(`${serverURL}/os/activity`)
    await expect(page.locator('.aos-table')).toBeVisible()
    await page.screenshot({ path: path.join(screenshotDir, 'activity.png'), fullPage: true })
  })
})