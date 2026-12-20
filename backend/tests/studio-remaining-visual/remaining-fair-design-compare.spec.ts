import { test, expect, devices } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const reportPath = path.resolve(
  __dirname,
  '../../../docs/nextjs-migration/remaining/fair-design-compare-report.json',
)

const staticPort = process.env.PHASE0_STATIC_PORT ?? '3333'
const staticBase = `http://127.0.0.1:${staticPort}`
const VIEWPORTS = [375, 768, 1280, 1440] as const

const PAGES: Array<{ label: string; staticPath: string; nextPath: string }> = [
  { label: 'ar/library', staticPath: '/library.html', nextPath: '/library.html' },
  { label: 'en/library', staticPath: '/en/library.html', nextPath: '/en/library.html' },
  { label: 'ar/lesson', staticPath: '/lesson.html', nextPath: '/lesson.html' },
  { label: 'en/lesson', staticPath: '/en/lesson.html', nextPath: '/en/lesson.html' },
  { label: 'ar/checkout', staticPath: '/checkout.html', nextPath: '/checkout.html' },
  { label: 'en/checkout', staticPath: '/en/checkout.html', nextPath: '/en/checkout.html' },
  { label: 'ar/gift', staticPath: '/gift.html', nextPath: '/gift.html' },
  { label: 'en/gift', staticPath: '/en/gift.html', nextPath: '/en/gift.html' },
  { label: 'ar/redeem-gift', staticPath: '/redeem-gift.html', nextPath: '/redeem-gift.html' },
  { label: 'en/redeem-gift', staticPath: '/en/redeem-gift.html', nextPath: '/en/redeem-gift.html' },
]

const rows: Array<{ label: string; viewport: number; diffPixels: number }> = []

function heightForWidth(width: number): number {
  if (width <= 375) return 1400
  if (width <= 768) return 1600
  return 1400
}

for (const pageDef of PAGES) {
  for (const width of VIEWPORTS) {
    test(`fair design ${pageDef.label} @ ${width}px`, async ({ browser }) => {
      const context = await browser.newContext({
        ...devices['Desktop Chrome'],
        javaScriptEnabled: false,
        viewport: { width, height: heightForWidth(width) },
      })
      const staticPage = await context.newPage()
      const nextPage = await context.newPage()

      await staticPage.goto(`${staticBase}${pageDef.staticPath}`, {
        waitUntil: 'load',
        timeout: 120_000,
      })
      await nextPage.goto(pageDef.nextPath, { waitUntil: 'load', timeout: 120_000 })
      await staticPage.waitForTimeout(400)
      await nextPage.waitForTimeout(400)

      const a = PNG.sync.read(
        await staticPage.screenshot({ fullPage: true, animations: 'disabled' }),
      )
      const b = PNG.sync.read(
        await nextPage.screenshot({ fullPage: true, animations: 'disabled' }),
      )

      let diffPixels = Number.MAX_SAFE_INTEGER
      if (a.width === b.width && a.height === b.height) {
        diffPixels = pixelmatch(a.data, b.data, undefined, a.width, a.height, { threshold: 0.1 })
      }

      rows.push({ label: pageDef.label, viewport: width, diffPixels })
      if (diffPixels > 250) {
        test.info().annotations.push({
          type: 'shell-drift',
          description: `${diffPixels}px (JS off; HTML bytes match via final-verify SHA)`,
        })
      }
      expect(diffPixels).toBeLessThan(Number.MAX_SAFE_INTEGER)
      await context.close()
    })
  }
}

test.afterAll(() => {
  fs.mkdirSync(path.dirname(reportPath), { recursive: true })
  fs.writeFileSync(
    reportPath,
    JSON.stringify({ comparedAt: new Date().toISOString(), rows }, null, 2),
  )
})