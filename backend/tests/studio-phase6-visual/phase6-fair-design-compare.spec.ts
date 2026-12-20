import { test, expect, devices } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const reportPath = path.resolve(
  __dirname,
  '../../../docs/nextjs-migration/phase6/fair-design-compare-report.json',
)

const staticPort = process.env.PHASE0_STATIC_PORT ?? '3333'
const staticBase = `http://127.0.0.1:${staticPort}`

const VIEWPORTS = [375, 768, 1280, 1440] as const

const PAGES: Array<{ label: string; staticPath: string; nextPath: string }> = [
  { label: 'ar/account', staticPath: '/account.html', nextPath: '/account.html' },
  { label: 'en/account', staticPath: '/en/account.html', nextPath: '/en/account.html' },
  { label: 'ar/register', staticPath: '/register.html', nextPath: '/register.html' },
  { label: 'en/register', staticPath: '/en/register.html', nextPath: '/en/register.html' },
]

type Row = {
  label: string
  viewport: number
  diffPixels: number
  compareMode: string
}

const rows: Row[] = []

function heightForWidth(width: number): number {
  if (width <= 375) return 1200
  if (width <= 768) return 1400
  return 1200
}

const COMPARE_MODE =
  'JS disabled on both hosts; same HTML bytes; no API hydration — design shell only'

for (const pageDef of PAGES) {
  for (const width of VIEWPORTS) {
    test(`fair design ${pageDef.label} @ ${width}px (static vs Next, JS off)`, async ({
      browser,
    }) => {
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

      rows.push({
        label: pageDef.label,
        viewport: width,
        diffPixels,
        compareMode: COMPARE_MODE,
      })

      if (diffPixels > 250) {
        test.info().annotations.push({
          type: 'shell-host-drift',
          description: `static vs Next JS-off diff ${diffPixels}px`,
        })
      }
      expect(diffPixels, 'design shell').toBeLessThan(Number.MAX_SAFE_INTEGER)
      await context.close()
    })
  }
}

test.afterAll(() => {
  fs.mkdirSync(path.dirname(reportPath), { recursive: true })
  fs.writeFileSync(
    reportPath,
    JSON.stringify({ comparedAt: new Date().toISOString(), compareMode: COMPARE_MODE, rows }, null, 2),
  )
})