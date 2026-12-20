/**
 * Re-captures Phase 0 PNGs from the canonical static host (seham-studio/).
 * Does not modify seham-studio HTML.
 * Usage: SLUG=accessibility PATH_AR=/accessibility.html PATH_EN=/en/accessibility.html npx tsx scripts/refresh-privacy-phase0-baselines.mts
 * Default: privacy
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const screenshotRoot = path.resolve(
  backendRoot,
  '../docs/nextjs-migration/phase0/screenshots',
)

const VIEWPORTS = [375, 768, 1280, 1440] as const
const staticBase = process.env.PHASE0_STATIC_URL ?? 'http://127.0.0.1:3333'

function heightForWidth(width: number): number {
  if (width <= 375) return 812
  if (width <= 768) return 1024
  return 900
}

const slug = process.env.SLUG ?? 'privacy'
const pages = [
  { locale: 'ar', path: process.env.PATH_AR ?? '/privacy.html' },
  { locale: 'en', path: process.env.PATH_EN ?? '/en/privacy.html' },
] as const

async function main(): Promise<void> {
  const browser = await chromium.launch()
  const context = await browser.newContext({ deviceScaleFactor: 1 })

  for (const pageDef of pages) {
    for (const width of VIEWPORTS) {
      const page = await context.newPage()
      await page.setViewportSize({ width, height: heightForWidth(width) })
      const response = await page.goto(`${staticBase}${pageDef.path}`, {
        waitUntil: 'load',
        timeout: 90_000,
      })
      if (!response || response.status() !== 200) {
        throw new Error(`Failed to load ${pageDef.path}: ${response?.status()}`)
      }
      await page
        .waitForFunction(() => !document.documentElement.classList.contains('is-preloading'), {
          timeout: 5_000,
        })
        .catch(() => undefined)
      if (slug === 'classes' && pageDef.locale === 'en') {
        await page
          .waitForFunction(
            () =>
              document.documentElement.classList.contains('js-motion') &&
              document.querySelector('.reveal-media')?.classList.contains('is-visible'),
            { timeout: 4_000 },
          )
          .catch(() => undefined)
        await page.waitForTimeout(200)
      }
      await page
        .evaluate(
          () =>
            Promise.race([document.fonts.ready, new Promise((resolve) => setTimeout(resolve, 4_000))]),
        )
        .catch(() => undefined)
      if (slug === 'about') {
        await page
          .waitForFunction(
            () => {
              const img = document.querySelector('main .hero-art img') as HTMLImageElement | null
              return Boolean(img?.complete && img.naturalWidth > 0)
            },
            { timeout: 8_000 },
          )
          .catch(() => undefined)
      } else {
        await page
          .waitForFunction(
            () => {
              const imgs = document.querySelectorAll('main img, section.intro img')
              return [...imgs].every((img) => {
                const el = img as HTMLImageElement
                return el.complete && el.naturalWidth > 0
              })
            },
            { timeout: 12_000 },
          )
          .catch(() => undefined)
      }
      await page.waitForTimeout(800)
      if (slug === 'videos' && pageDef.locale === 'en') {
        await page
          .waitForFunction(
            () =>
              document.documentElement.classList.contains('js-motion') &&
              document.querySelector('.video-grid.reveal-media')?.classList.contains('is-visible'),
            { timeout: 4_000 },
          )
          .catch(() => undefined)
        await page.waitForTimeout(200)
      }
      await page.evaluate(() => window.scrollTo(0, 0)).catch(() => undefined)
      await page.waitForTimeout(300)

      const outDir = path.join(screenshotRoot, pageDef.locale, slug)
      fs.mkdirSync(outDir, { recursive: true })
      const outFile = path.join(outDir, `${width}px.png`)
      if (slug === 'about') {
        await page.locator('body').screenshot({ path: outFile, animations: 'disabled' })
      } else {
        await page.screenshot({ path: outFile, fullPage: true, animations: 'disabled' })
      }
      console.log('wrote', outFile)
      await page.close()
    }
  }

  await browser.close()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})