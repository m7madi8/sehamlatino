import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const baselineRoot = path.resolve(__dirname, '../../../docs/nextjs-migration/phase0/screenshots')
const reportPath = path.resolve(
  __dirname,
  '../../../docs/nextjs-migration/react-prototype/videos-pixel-report.json',
)

const VIEWPORTS = [375, 768, 1280, 1440] as const

const PAGES: Array<{ locale: 'ar' | 'en'; path: string; titleNeedle: string }> = [
  { locale: 'ar', path: '/videos.html', titleNeedle: 'فيديوهات' },
  { locale: 'en', path: '/en/videos.html', titleNeedle: 'Dance Videos' },
]

type Row = {
  locale: string
  viewport: number
  diffPixels: number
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

async function waitStudioReady(page: import('@playwright/test').Page, locale: 'ar' | 'en') {
  await page
    .waitForFunction(() => !document.documentElement.classList.contains('is-preloading'), {
      timeout: 5_000,
    })
    .catch(() => undefined)
  if (locale === 'en') {
    await page
      .waitForFunction(
        () =>
          document.documentElement.classList.contains('js-motion') &&
          document.querySelector('.video-grid.reveal-media')?.classList.contains('is-visible'),
        { timeout: 4_000 },
      )
      .catch(() => undefined)
  }
  await page.waitForTimeout(800)
}

for (const pageDef of PAGES) {
  test(`${pageDef.locale} videos interactions`, async ({ page }) => {
    await page.goto(pageDef.path, { waitUntil: 'load', timeout: 120_000 })
    await waitStudioReady(page, pageDef.locale)

    const links = page.locator('a.video-link')
    await expect(links).toHaveCount(2)
    for (let i = 0; i < 2; i++) {
      const link = links.nth(i)
      await expect(link).toHaveAttribute('href', 'https://www.instagram.com/sehamlatin/')
      await expect(link).toHaveAttribute('target', '_blank')
      await expect(link).toHaveAttribute('rel', /noopener/)
    }

    await page.locator('button.menu-trigger').click()
    const menuOpen = await page.locator('#sl-menu').evaluate((el) => (el as HTMLDialogElement).open)
    expect(menuOpen).toBe(true)
    await page.keyboard.press('Escape')

    const notice = page.locator('p.notice')
    await expect(notice).toBeVisible()
  })

  for (const width of VIEWPORTS) {
    test(`${pageDef.locale} videos @ ${width}px pixel diff`, async ({ page }) => {
      const baselineFile = path.join(baselineRoot, pageDef.locale, 'videos', `${width}px.png`)
      expect(fs.existsSync(baselineFile), `baseline missing: ${baselineFile}`).toBe(true)

      await page.setViewportSize({ width, height: heightForWidth(width) })
      await page.goto(pageDef.path, { waitUntil: 'load', timeout: 120_000 })
      await waitStudioReady(page, pageDef.locale)

      const title = await page.title()
      const seoTitleOk = title.includes(pageDef.titleNeedle)
      const canonical = await page.locator('link[rel="canonical"]').getAttribute('href')
      const canonicalOk = Boolean(
        canonical &&
          (pageDef.locale === 'ar'
            ? canonical.includes('videos.html') && !canonical.includes('/en/')
            : canonical.includes('/en/videos.html')),
      )

      const expected = loadPng(baselineFile)
      const actualBuf = await page.screenshot({ fullPage: true, animations: 'disabled' })
      const actual = PNG.sync.read(actualBuf)

      expect(actual.width, 'width vs baseline').toBe(expected.width)
      const height = Math.min(expected.height, actual.height)
      const expCrop = new PNG({ width: expected.width, height })
      const actCrop = new PNG({ width: actual.width, height })
      PNG.bitblt(expected, expCrop, 0, 0, expected.width, height, 0, 0)
      PNG.bitblt(actual, actCrop, 0, 0, actual.width, height, 0, 0)

      const diffPixels = pixelmatch(expCrop.data, actCrop.data, undefined, expected.width, height, {
        threshold: 0.1,
      })

      rows.push({ locale: pageDef.locale, viewport: width, diffPixels, seoTitleOk, canonicalOk })

      expect(seoTitleOk, `title: ${title}`).toBe(true)
      expect(canonicalOk, `canonical: ${canonical}`).toBe(true)
      expect(diffPixels, `pixel diff ${diffPixels}`).toBeLessThanOrEqual(250)
    })
  }
}

test.afterAll(() => {
  if (rows.length === 0) return
  fs.mkdirSync(path.dirname(reportPath), { recursive: true })
  fs.writeFileSync(
    reportPath,
    JSON.stringify(
      {
        comparedAt: new Date().toISOString(),
        rows,
        allPass: rows.every((r) => r.diffPixels <= 250 && r.seoTitleOk && r.canonicalOk),
      },
      null,
      2,
    ),
  )
})