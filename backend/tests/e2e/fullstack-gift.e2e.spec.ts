import path from 'node:path'

import { test, expect } from '@playwright/test'

import { seedTestUser } from '../helpers/seedUser'
import { loadE2eEnvIfPresent } from '../helpers/e2e-env.js'
import { GIFT_PRODUCTS_COLLECTION } from '@/lib/constants'
import { issueTestGiftVoucher } from '@/services/gift-redemption'
import { normalizeEmail } from '@/lib/normalize-email'

const shotDir = path.join('test-results', 'fullstack', 'gifts')

async function getPayload() {
  loadE2eEnvIfPresent()
  const { default: payloadConfig } = await import('@/payload.config')
  const { getPayload: gp } = await import('payload')
  return gp({ config: await payloadConfig })
}

test.describe('Full-stack gift experience', () => {
  test.beforeAll(async () => {
    await seedTestUser()
  })

  for (const locale of ['en', 'ar'] as const) {
    const prefix = locale === 'en' ? '/en' : ''
    const homePath = locale === 'en' ? '/en/index.html' : '/index.html'

    test(`gift modal (${locale}) — selection opens recipient details`, async ({ page, baseURL }) => {
      const site = baseURL!
      await page.setViewportSize(locale === 'en' ? { width: 1280, height: 900 } : { width: 390, height: 844 })

      await page.goto(`${site}${homePath}`)
      await page.waitForLoadState('domcontentloaded')

      const open = page.locator('[data-seham-gift-open]').first()
      await expect(open).toBeVisible({ timeout: 15000 })
      await open.click()

      const dialog = page.locator('#seham-gift-modal')
      await expect(dialog).toBeVisible()
      await dialog.locator('input[value="online-course"]').check()
      await dialog.locator('button.slg-next').click()
      await expect(dialog.locator('form')).toHaveAttribute('data-slg-step', '2')
      await expect(dialog.locator('#seham-gift-title')).toContainText(locale === 'en' ? /Gift details/i : /تفاصيل الإهداء/)

      const giftsApi = await page.request.get(`${site}/api/academy/v1/gifts?locale=${locale}`)
      expect(giftsApi.status()).toBe(200)
      const catalog = (await giftsApi.json()) as { gifts: { slug: string }[] }
      expect(catalog.gifts.length).toBeGreaterThan(0)

      await page.screenshot({
        path: path.join(shotDir, `gift-modal-${locale}-${locale === 'en' ? 'desktop' : 'mobile'}.png`),
        fullPage: true,
      })
    })
  }

  test('redeem flow activates course in library', async ({ page, baseURL }) => {
    const site = baseURL!
    const payload = await getPayload()
    const products = await payload.find({
      collection: GIFT_PRODUCTS_COLLECTION,
      where: { slug: { equals: 'online-course-gift' } },
      limit: 1,
      overrideAccess: true,
    })
    const { redemptionCode } = await issueTestGiftVoucher(payload, {
      giftProductId: products.docs[0]!.id,
      recipientEmail: 'fs-redeem@example.test',
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
    })

    const email = normalizeEmail(`fs-gift-redeem-${Date.now()}@example.test`)
    const password = 'SehamTest2026!'
    await page.request.post(`${site}/api/academy/v1/auth/register`, {
      headers: { origin: site, 'Content-Type': 'application/json' },
      data: { firstName: 'Gift', lastName: 'User', email, password, preferredLanguage: 'en' },
    })
    await page.request.post(`${site}/api/academy/v1/auth/login`, {
      headers: { origin: site, 'Content-Type': 'application/json' },
      data: { email, password },
    })

    await page.goto(`${site}/en/redeem-gift.html`)
    await page.fill('input[name="code"]', redemptionCode)
    await page.click('button[type="submit"]')
    await expect(page.locator('[data-gift-redeem-status]')).toContainText(/library|added|مكتبتك/i, {
      timeout: 15000,
    })

    await page.goto(`${site}/en/library.html`)
    await page.waitForLoadState('networkidle')
    const lib = await page.request.get(`${site}/api/academy/v1/me/library`, { headers: { origin: site } })
    const body = (await lib.json()) as { library: { course: { slug: string } }[] }
    expect(body.library.some((r) => r.course.slug === 'bachata-lady-style')).toBe(true)

    await page.screenshot({ path: path.join(shotDir, 'redeem-library-en.png'), fullPage: true })

    const dup = await page.request.post(`${site}/api/academy/v1/me/gifts/redeem`, {
      headers: { origin: site, 'Content-Type': 'application/json' },
      data: { code: redemptionCode },
    })
    expect(dup.status()).toBe(409)
  })
})