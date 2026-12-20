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
  '../../../docs/nextjs-migration/phase3/visual-compare-report.json',
)

const VIEWPORTS = [375, 768, 1280, 1440] as const

const PAGES: Array<{ slug: string; locale: 'ar' | 'en'; path: string; titleNeedle: string }> =
  [
    { slug: 'about', locale: 'ar', path: '/about.html', titleNeedle: 'قصتي' },
    { slug: 'about', locale: 'en', path: '/en/about.html', titleNeedle: 'My Story' },
    { slug: 'classes', locale: 'ar', path: '/classes.html', titleNeedle: 'حصص' },
    { slug: 'classes', locale: 'en', path: '/en/classes.html', titleNeedle: 'Classes' },
    { slug: 'coaching', locale: 'ar', path: '/coaching.html', titleNeedle: 'دروس' },
    {
      slug: 'coaching',
      locale: 'en',
      path: '/en/coaching.html',
      titleNeedle: 'Private Dance',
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
    test(`${pageDef.locale}/${pageDef.slug} @ ${width}px vs Phase 0 baseline`, async ({ page }) => {
      const baselineFile = path.join(
        baselineRoot,
        pageDef.locale,
        pageDef.slug,
        `${width}px.png`,
      )
      const baselineMissing = !fs.existsSync(baselineFile)

      await page.setViewportSize({ width, height: heightForWidth(width) })

      // Phase 0 baselines used static host with API 502 (see static-server.mts).
      if (pageDef.slug === 'coaching') {
        await page.route('**/api/academy/v1/private-lesson-offerings**', (route) =>
          route.fulfill({
            status: 502,
            contentType: 'text/plain; charset=utf-8',
            body: 'Academy API not available in Phase 0 static baseline host',
          }),
        )
      }

      await page.goto(pageDef.path, { waitUntil: 'load', timeout: 120_000 })
      await page
        .waitForFunction(
          () => !document.documentElement.classList.contains('is-preloading'),
          { timeout: 5_000 },
        )
        .catch(() => undefined)

      if (pageDef.slug === 'coaching') {
        // Match Phase 0 static host (API 502 + error status visible).
        await page.waitForTimeout(800)
        await page
          .waitForFunction(
            () => {
              const st = document.getElementById('coachingFormStatus')
              return st && !st.hidden
            },
            { timeout: 8_000 },
          )
          .catch(() => undefined)
      } else {
        // Same cadence as Phase 0 baseline capture (studio-baseline.spec.ts).
        await page.waitForTimeout(800)
      }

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
      })

      expect(baselineMissing, `missing baseline ${baselineFile}`).toBe(false)
      expect(seoTitleOk, `title mismatch: ${title}`).toBe(true)
      expect(canonicalOk, `canonical mismatch: ${canonical}`).toBe(true)
      expect(diffPixels, `pixel diff ${diffPixels}`).toBeLessThanOrEqual(250)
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
        rows,
        allPass: rows.every(
          (r) =>
            !r.baselineMissing && r.diffPixels === 0 && r.seoTitleOk && r.canonicalOk,
        ),
      },
      null,
      2,
    ),
  )
})