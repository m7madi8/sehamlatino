import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const baselineRoot = path.resolve(
  __dirname,
  '../../../docs/nextjs-migration/phase0/screenshots',
)
const reportPath = path.resolve(
  __dirname,
  '../../../docs/nextjs-migration/phase5/phase0-baseline-record.json',
)

const VIEWPORTS = [375, 768, 1280, 1440] as const

const PAGES: Array<{ slug: string; locale: 'ar' | 'en'; path: string; titleNeedle: string }> =
  [
    { slug: 'home', locale: 'ar', path: '/', titleNeedle: 'سهام لاتينو' },
    { slug: 'home', locale: 'en', path: '/en/', titleNeedle: 'Seham Latino' },
  ]

const CONTEXT =
  'Next + live Academy API vs Phase 0 PNG (static host, API 502). Record only — not a design regression signal.'

type Row = {
  slug: string
  locale: string
  viewport: number
  diffPixels: number
  apiNote: string
}

const rows: Row[] = []

function loadPng(filePath: string): PNG {
  return PNG.sync.read(fs.readFileSync(filePath))
}

function heightForWidth(width: number): number {
  if (width <= 375) return 812
  if (width <= 768) return 1024
  return 900
}

for (const pageDef of PAGES) {
  for (const width of VIEWPORTS) {
    test(`${pageDef.locale}/home @ ${width}px vs Phase 0 (hydrated, record)`, async ({ page }) => {
      const apiHits: string[] = []
      page.on('response', (res) => {
        const url = res.url()
        if (url.includes('/api/academy/v1/')) {
          apiHits.push(`${res.status()} ${url.split('/api/academy/v1')[1]?.split('?')[0]}`)
        }
      })

      const baselineFile = path.join(
        baselineRoot,
        pageDef.locale,
        pageDef.slug,
        `${width}px.png`,
      )

      await page.setViewportSize({ width, height: heightForWidth(width) })
      await page.goto(pageDef.path, { waitUntil: 'load', timeout: 120_000 })
      await page
        .waitForFunction(
          () => !document.documentElement.classList.contains('is-preloading'),
          { timeout: 5_000 },
        )
        .catch(() => undefined)
      await page
        .waitForResponse((r) => r.url().includes('/api/academy/v1/courses'), { timeout: 30_000 })
        .catch(() => undefined)
      await page.waitForTimeout(800)

      const title = await page.title()
      expect(title.includes(pageDef.titleNeedle)).toBe(true)

      let diffPixels = -1
      if (fs.existsSync(baselineFile)) {
        const actualBuf = await page.screenshot({ fullPage: true, animations: 'disabled' })
        const expected = loadPng(baselineFile)
        const actual = PNG.sync.read(actualBuf)
        if (expected.width === actual.width && expected.height === actual.height) {
          diffPixels = pixelmatch(
            expected.data,
            actual.data,
            undefined,
            expected.width,
            expected.height,
            { threshold: 0.1 },
          )
        } else {
          diffPixels = Number.MAX_SAFE_INTEGER
        }
      }

      rows.push({
        slug: pageDef.slug,
        locale: pageDef.locale,
        viewport: width,
        diffPixels,
        apiNote: apiHits.slice(0, 5).join('; ') || 'no API observed',
      })

      if (diffPixels > 250) {
        test.info().annotations.push({
          type: 'api-era-drift',
          description: `pixel diff ${diffPixels} (${rows[rows.length - 1].apiNote})`,
        })
      }
    })
  }
}

test.afterAll(() => {
  fs.mkdirSync(path.dirname(reportPath), { recursive: true })
  fs.writeFileSync(
    reportPath,
    JSON.stringify({ comparedAt: new Date().toISOString(), context: CONTEXT, rows }, null, 2),
  )
})