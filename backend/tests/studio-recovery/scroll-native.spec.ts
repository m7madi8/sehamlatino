import { test, expect } from '@playwright/test'

test('desktop marketing shell mounts Lenis once', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(
    () => !document.documentElement.classList.contains('is-preloading'),
    { timeout: 60_000 },
  )
  const flags = await page.evaluate(() => ({
    reactLenis: !!window.__sehamReactLenis,
    lenis: !!window.__sehamLenis,
    lenisHtml: document.documentElement.dataset.lenisReact,
    lenisClass: document.documentElement.classList.contains('lenis'),
  }))
  expect(flags.lenisHtml).toBe('1')
  expect(flags.reactLenis).toBe(true)
  expect(flags.lenis).toBe(true)
  expect(flags.lenisClass).toBe(true)
})

test('wheel scroll is smoothed (multi-frame glide)', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle', timeout: 120_000 })
  await page.waitForFunction(
    () => !document.documentElement.classList.contains('is-preloading'),
    { timeout: 60_000 },
  )
  await page.evaluate(() => window.scrollTo(0, 0))
  const before = await page.evaluate(() => window.scrollY)
  await page.mouse.wheel(0, 900)
  const samples: number[] = [before]
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(50)
    samples.push(await page.evaluate(() => window.scrollY))
  }
  expect(samples[samples.length - 1]).toBeGreaterThan(before + 40)
  const steps = samples.slice(1).filter((y, i) => y > samples[i])
  expect(steps.length).toBeGreaterThanOrEqual(3)
})