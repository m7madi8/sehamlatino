import { test, expect } from '@playwright/test'

test('hero lede and CTA stay visible after preloader', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle', timeout: 120_000 })
  await page.waitForFunction(
    () => !document.documentElement.classList.contains('is-preloading'),
    { timeout: 60_000 },
  )
  await page.waitForTimeout(4500)

  const lede = page.locator('.hero-enter--3')
  const cta = page.locator('.hero-actions.hero-enter--4')

  await expect(lede).toBeVisible()
  await expect(cta).toBeVisible()

  const ledeOpacity = await lede.evaluate((el) => getComputedStyle(el).opacity)
  const ctaOpacity = await cta.evaluate((el) => getComputedStyle(el).opacity)
  expect(Number(ledeOpacity)).toBeGreaterThan(0.95)
  expect(Number(ctaOpacity)).toBeGreaterThan(0.95)
})