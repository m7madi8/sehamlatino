import path from 'node:path'

import { test, expect } from '@playwright/test'

import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'
import { loadE2eEnvIfPresent } from '../helpers/e2e-env.js'
import { GIFT_PRODUCTS_COLLECTION } from '@/lib/constants'
import { issueTestGiftVoucher } from '@/services/gift-redemption'

const screenshotDir = path.join('test-results', 'screenshots', 'gifts-os')

async function getPayload() {
  loadE2eEnvIfPresent()
  const { default: payloadConfig } = await import('@/payload.config')
  const { getPayload: gp } = await import('payload')
  return gp({ config: await payloadConfig })
}

test.describe('Gift commerce (API + Academy OS)', () => {
  test.beforeAll(async () => {
    await seedTestUser()
  })

  test.afterAll(async () => {
    await cleanupTestUser()
  })

  test('public gifts catalog is available', async ({ request, baseURL }) => {
    const res = await request.get(`${baseURL}/api/academy/v1/gifts?locale=en`)
    expect(res.status()).toBe(200)
    const body = (await res.json()) as { gifts: { slug: string }[] }
    expect(body.gifts.some((g) => g.slug === 'online-course-gift')).toBe(true)
  })

  test('gift checkout stays disabled without verified payment', async ({ request, baseURL }) => {
    const email = `gift-e2e-${Date.now()}@example.test`
    const reg = await request.post(`${baseURL}/api/academy/v1/auth/register`, {
      headers: { origin: baseURL!, 'Content-Type': 'application/json' },
      data: { firstName: 'Gift', lastName: 'Buyer', email, password: 'SehamTest2026!' },
    })
    expect(reg.status()).toBe(201)
    await request.post(`${baseURL}/api/academy/v1/auth/login`, {
      headers: { origin: baseURL!, 'Content-Type': 'application/json' },
      data: { email, password: 'SehamTest2026!' },
    })
    const checkout = await request.post(`${baseURL}/api/academy/v1/gifts/checkout`, {
      headers: {
        origin: baseURL!,
        'Content-Type': 'application/json',
        'Idempotency-Key': `gift-e2e-${Date.now()}`,
      },
      data: { giftSlug: 'online-course-gift', currency: 'ILS' },
    })
    expect([403, 503]).toContain(checkout.status())
  })

  test('student cannot call staff voucher revocation API', async ({ request, baseURL }) => {
    const email = `gift-nostaff-${Date.now()}@example.test`
    await request.post(`${baseURL}/api/academy/v1/auth/register`, {
      headers: { origin: baseURL!, 'Content-Type': 'application/json' },
      data: { firstName: 'No', lastName: 'Staff', email, password: 'SehamTest2026!' },
    })
    const res = await request.patch(`${baseURL}/api/gift-vouchers/1`, {
      headers: { origin: baseURL!, 'Content-Type': 'application/json' },
      data: { status: 'revoked' },
    })
    expect([401, 403, 404]).toContain(res.status())
  })

  test('staff can browse gifts console', async ({ page, baseURL }) => {
    const login = await page.request.post(`${baseURL}/os/api/auth/login`, {
      headers: { origin: String(baseURL), 'Content-Type': 'application/json' },
      data: { email: testUser.email, password: testUser.password },
    })
    expect(login.ok()).toBe(true)
    await page.goto(`${baseURL}/os`)

    await page.goto(`${baseURL}/os/gifts`)
    await expect(page.locator('.aos-workspace, .os-workspace').first()).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.screenshot({ path: path.join(screenshotDir, 'gifts-overview.png'), fullPage: true })

    await page.goto(`${baseURL}/os/gifts/products`)
    await expect(page.locator('.aos-workspace, .os-workspace').first()).toBeVisible()
    await page.screenshot({ path: path.join(screenshotDir, 'gifts-products.png'), fullPage: true })

    const payload = await getPayload()
    const products = await payload.find({
      collection: GIFT_PRODUCTS_COLLECTION,
      where: { slug: { equals: 'private-lesson-gift' } },
      limit: 1,
      overrideAccess: true,
    })
    const { voucherId } = await issueTestGiftVoucher(payload, {
      giftProductId: products.docs[0]!.id,
      recipientEmail: 'manual-e2e@example.test',
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
    })
    await page.goto(`${baseURL}/os/gifts/vouchers/${voucherId}`)
    await expect(page.getByText(/manual coordination|تنسيق الخدمة/i)).toBeVisible()
    await page.screenshot({ path: path.join(screenshotDir, 'voucher-manual.png'), fullPage: true })
  })

  test('authenticated redemption updates library', async ({ request, baseURL }) => {
    const payload = await getPayload()
    const products = await payload.find({
      collection: GIFT_PRODUCTS_COLLECTION,
      where: { slug: { equals: 'online-course-gift' } },
      limit: 1,
      overrideAccess: true,
    })
    const productId = products.docs[0]?.id
    expect(productId).toBeTruthy()

    const { redemptionCode } = await issueTestGiftVoucher(payload, {
      giftProductId: productId!,
      recipientEmail: 'gift-redeem-e2e@example.test',
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
    })

    const email = `gift-redeem-${Date.now()}@example.test`
    const password = 'SehamTest2026!'
    await request.post(`${baseURL}/api/academy/v1/auth/register`, {
      headers: { origin: baseURL!, 'Content-Type': 'application/json' },
      data: { firstName: 'Gift', lastName: 'Redeem', email, password },
    })
    await request.post(`${baseURL}/api/academy/v1/auth/login`, {
      headers: { origin: baseURL!, 'Content-Type': 'application/json' },
      data: { email, password },
    })

    const redeem = await request.post(`${baseURL}/api/academy/v1/me/gifts/redeem`, {
      headers: { origin: baseURL!, 'Content-Type': 'application/json' },
      data: { code: redemptionCode },
    })
    expect(redeem.status()).toBe(200)

    const library = await request.get(`${baseURL}/api/academy/v1/me/library`, {
      headers: { origin: baseURL! },
    })
    const libBody = (await library.json()) as { library: { course: { slug: string } }[] }
    expect(libBody.library.some((r) => r.course.slug === 'bachata-lady-style')).toBe(true)
  })
})