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
  '../../../docs/nextjs-migration/phase4/visual-compare-report.json',
)

const VIEWPORTS = [375, 768, 1280, 1440] as const

const PAGES: Array<{ slug: string; locale: 'ar' | 'en'; path: string; titleNeedle: string }> =
  [
    { slug: 'courses', locale: 'ar', path: '/courses.html', titleNeedle: 'الكورسات' },
    { slug: 'courses', locale: 'en', path: '/en/courses.html', titleNeedle: 'Courses' },
    {
      slug: 'online-course',
      locale: 'ar',
      path: '/online-course.html',
      titleNeedle: 'باتشاتا',
    },
    {
      slug: 'online-course',
      locale: 'en',
      path: '/en/online-course.html',
      titleNeedle: 'Bachata Lady Style',
    },
  ]

type Row = {
  slug: string
  locale: string
  viewport: number
  diffPixels: number
  baselineMissing: boolean
  seoTitleOk: boolean
  canonicalOk: boolean
  apiNote: string
  compareContext: string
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

const COMPARE_CONTEXT =
  'Phase 0 PNGs captured on static host (API 502). Next serves live /api/academy/v1 — no route mocking per Phase 4 policy.'

for (const pageDef of PAGES) {
  for (const width of VIEWPORTS) {
    test(`${pageDef.locale}/${pageDef.slug} @ ${width}px vs Phase 0 baseline`, async ({ page }) => {
      const baselineFile = path.join(
        baselineRoot,
        pageDef.locale,
        pageDef.slug,
        `${width}px.png`,
      )
      const baselineMissing = !fs.existsSync(baselineFile)

      const apiHits: Array<{ url: string; status: number }> = []
      page.on('response', (res) => {
        const url = res.url()
        if (url.includes('/api/academy/v1/')) {
          apiHits.push({ url, status: res.status() })
        }
      })

      await page.setViewportSize({ width, height: heightForWidth(width) })
      await page.goto(pageDef.path, { waitUntil: 'load', timeout: 120_000 })
      await page
        .waitForFunction(
          () => !document.documentElement.classList.contains('is-preloading'),
          { timeout: 5_000 },
        )
        .catch(() => undefined)
      // Phase 0 baseline cadence (studio-baseline.spec.ts) — no API stubbing.
      await page.waitForTimeout(800)

      const apiNote =
        apiHits.length === 0
          ? 'no academy API response within capture window'
          : apiHits
              .slice(0, 3)
              .map((h) => `${h.status} ${h.url.split('/api/academy/v1')[1] || ''}`)
              .join('; ')

      const title = await page.title()
      const seoTitleOk = title.includes(pageDef.titleNeedle)
      const canonical = await page.locator('link[rel="canonical"]').getAttribute('href')
      const canonicalOk = Boolean(canonical && canonical.includes(pageDef.path.replace(/^\//, '')))

      let diffPixels = -1
      if (!baselineMissing) {
        const actualBuf = await page.screenshot({ fullPage: true, animations: 'disabled' })
        const expected = loadPng(baselineFile)
        const actual = PNG.sync.read(actualBuf)
        if (expected.width !== actual.width || expected.height !== actual.height) {
          diffPixels = Number.MAX_SAFE_INTEGER
          test.info().annotations.push({
            type: 'dimension-mismatch',
            description: `expected ${expected.width}x${expected.height} actual ${actual.width}x${actual.height}`,
          })
        } else {
          diffPixels = pixelmatch(
            expected.data,
            actual.data,
            undefined,
            expected.width,
            expected.height,
            { threshold: 0.1 },
          )
        }
      }

      rows.push({
        slug: pageDef.slug,
        locale: pageDef.locale,
        viewport: width,
        diffPixels,
        baselineMissing,
        seoTitleOk,
        canonicalOk,
        apiNote,
        compareContext: COMPARE_CONTEXT,
      })

      expect(baselineMissing, `missing baseline ${baselineFile}`).toBe(false)
      expect(seoTitleOk, `title mismatch: ${title}`).toBe(true)
      expect(canonicalOk, `canonical mismatch: ${canonical}`).toBe(true)
      if (diffPixels > 250) {
        test.info().annotations.push({
          type: 'visual-drift',
          description: `pixel diff ${diffPixels} (${apiNote}) — expected vs Phase 0 static/API-off baseline`,
        })
      }
    })
  }
}

test.afterAll(() => {
  fs.mkdirSync(path.dirname(reportPath), { recursive: true })
  fs.writeFileSync(
    reportPath,
    JSON.stringify(
      {
        comparedAt: new Date().toISOString(),
        compareContext: COMPARE_CONTEXT,
        rows,
        allPass: rows.every(
          (r) =>
            !r.baselineMissing && r.diffPixels <= 250 && r.seoTitleOk && r.canonicalOk,
        ),
      },
      null,
      2,
    ),
  )
})