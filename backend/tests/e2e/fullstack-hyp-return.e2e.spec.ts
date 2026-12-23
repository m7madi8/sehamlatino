import { test, expect } from '@playwright/test'

import { normalizeEmail } from '@/lib/normalize-email'

const password = 'SehamTest2026!'

async function registerAndLogin(
  request: import('@playwright/test').APIRequestContext,
  site: string,
  suffix: string,
) {
  const email = normalizeEmail(`hyp-ret-${suffix}-${Date.now()}@example.test`)
  const reg = await request.post(`${site}/api/academy/v1/auth/register`, {
    headers: { origin: site, 'Content-Type': 'application/json' },
    data: {
      firstName: 'Hyp',
      lastName: suffix,
      email,
      password,
      preferredLanguage: suffix === 'ar' ? 'ar' : 'en',
    },
  })
  expect(reg.status()).toBe(201)
  const loginRes = await request.post(`${site}/api/academy/v1/auth/login`, {
    headers: { origin: site, 'Content-Type': 'application/json' },
    data: { email, password },
  })
  expect(loginRes.status()).toBe(200)
}

test.describe('Hyp checkout — hosted redirect shell', () => {
  for (const locale of ['en', 'ar'] as const) {
    const prefix = locale === 'en' ? '/en' : ''
    test(`${locale}: checkout page has no Hyp iframe embed`, async ({ page, baseURL }) => {
      await page.goto(`${baseURL!}${prefix}/checkout.html`)
      await expect(page.locator('[data-academy-hyp-frame]')).toHaveCount(0)
      await expect(page.locator('[data-academy-hyp-embed]')).toHaveCount(0)
    })
  }
})

test.describe('Hyp return UX — query forgery (2A.4)', () => {
  for (const locale of ['en', 'ar'] as const) {
    const prefix = locale === 'en' ? '/en' : ''
    const confirmedSnippet =
      locale === 'en' ? /order is confirmed/i : /تأكيد الطلب/
    const pendingSnippet = locale === 'en' ? /verif/i : /التحقق/

    test(`${locale}: forged payment=success does not show confirmed copy`, async ({ page, baseURL }) => {
      const site = baseURL!
      await registerAndLogin(page.request, site, locale)
      await page.goto(
        `${site}${prefix}/checkout.html?payment=success&order=SEA-20990101-FORGED`,
      )
      await page.waitForFunction(() =>
        document.body.classList.contains('is-auth-ready'),
      )
      const status = page.locator('[data-academy-checkout-status]')
      await expect(status).toBeVisible({ timeout: 30_000 })
      const text = (await status.textContent()) ?? ''
      expect(text).not.toMatch(confirmedSnippet)
      expect(text).toMatch(pendingSnippet)
    })

    test(`${locale}: reload return URL keeps safe status (no false confirmed)`, async ({
      page,
      baseURL,
    }) => {
      const site = baseURL!
      await registerAndLogin(page.request, site, `reload-${locale}`)
      const url = `${site}${prefix}/checkout.html?payment=success&order=SEA-20990101-FORGED`
      await page.goto(url)
      await page.waitForFunction(() =>
        document.body.classList.contains('is-auth-ready'),
      )
      await page.reload()
      await page.waitForFunction(() =>
        document.body.classList.contains('is-auth-ready'),
      )
      const text = (await page.locator('[data-academy-checkout-status]').textContent()) ?? ''
      expect(text).not.toMatch(confirmedSnippet)
    })
  }
})