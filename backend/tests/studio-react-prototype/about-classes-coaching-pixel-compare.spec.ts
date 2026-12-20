import { test, expect, type Page } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const baselineRoot = path.resolve(__dirname, '../../../docs/nextjs-migration/phase0/screenshots')
const reportPath = path.resolve(
  __dirname,
  '../../../docs/nextjs-migration/react-prototype/about-classes-coaching-pixel-report.json',
)

const VIEWPORTS = [375, 768, 1280, 1440] as const

type PageDef = {
  slug: string
  locale: 'ar' | 'en'
  path: string
  titleNeedle: string
  canonicalCheck: (href: string | null) => boolean
  waitReveal: boolean
  interactions: (page: Page) => Promise<void>
}

function heightForWidth(width: number): number {
  if (width <= 375) return 812
  if (width <= 768) return 1024
  return 900
}

async function blockAcademyApi(page: Page) {
  await page.route('**/api/academy/v1/**', (route) => {
    route.fulfill({
      status: 502,
      contentType: 'application/json',
      body: '{}',
    })
  })
}

async function waitStudioReady(page: Page, waitReveal: boolean, slug?: string) {
  await page
    .waitForFunction(() => !document.documentElement.classList.contains('is-preloading'), {
      timeout: 5_000,
    })
    .catch(() => undefined)
  if (waitReveal) {
    await page
      .waitForFunction(
        () =>
          document.documentElement.classList.contains('js-motion') &&
          document.querySelector('.reveal-media, .reveal-line')?.classList.contains('is-visible'),
        { timeout: 4_000 },
      )
      .catch(() => undefined)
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
  await page.evaluate(() => window.scrollTo(0, 0)).catch(() => undefined)
}

/** Full-document capture via body bounds (stable on very tall editorial pages). */
async function captureFullDocumentScreenshot(page: Page): Promise<Buffer> {
  return page.locator('body').screenshot({ animations: 'disabled', timeout: 90_000 })
}

const PAGE_DEFS: PageDef[] = [
  {
    slug: 'about',
    locale: 'ar',
    path: '/about.html',
    titleNeedle: 'قصتي',
    canonicalCheck: (c) => Boolean(c?.includes('about.html') && !c.includes('/en/')),
    waitReveal: false,
    interactions: async (page) => {
      await expect(page.locator('nav.chapters a')).toHaveCount(3)
      await expect(page.locator('a.hero-link[href="#beginnings"]')).toBeVisible()
      await page.locator('button.menu-trigger').click()
      expect(await page.locator('#sl-menu').evaluate((el) => (el as HTMLDialogElement).open)).toBe(
        true,
      )
      await page.keyboard.press('Escape')
    },
  },
  {
    slug: 'about',
    locale: 'en',
    path: '/en/about.html',
    titleNeedle: 'My Story',
    canonicalCheck: (c) => Boolean(c?.includes('/en/about.html')),
    waitReveal: false,
    interactions: async (page) => {
      await expect(page.locator('nav.chapters a')).toHaveCount(3)
      await expect(page.locator('a.hero-link[href="#beginnings"]')).toBeVisible()
    },
  },
  {
    slug: 'classes',
    locale: 'ar',
    path: '/classes.html',
    titleNeedle: 'حيفا',
    canonicalCheck: (c) => Boolean(c?.includes('classes.html') && !c.includes('/en/')),
    waitReveal: false,
    interactions: async (page) => {
      await expect(page.locator('article.course-tile')).toHaveCount(3)
      await expect(page.locator('#beginners')).toBeVisible()
      await expect(page.locator('section.intro-split')).toBeVisible()
    },
  },
  {
    slug: 'classes',
    locale: 'en',
    path: '/en/classes.html',
    titleNeedle: 'Haifa',
    canonicalCheck: (c) => Boolean(c?.includes('/en/classes.html')),
    waitReveal: true,
    interactions: async (page) => {
      await expect(page.locator('article.course-tile')).toHaveCount(3)
      await expect(page.locator('a.course-cta').first()).toBeVisible()
    },
  },
  {
    slug: 'coaching',
    locale: 'ar',
    path: '/coaching.html',
    titleNeedle: 'دروس',
    canonicalCheck: (c) => Boolean(c?.includes('coaching.html') && !c.includes('/en/')),
    waitReveal: false,
    interactions: async (page) => {
      await expect(page.locator('#coachingForm')).toHaveCount(1)
      await expect(page.locator('.sl-coaching-nav a[href="#form"]')).toBeVisible()
      const prevented = await page.locator('#coachingForm').evaluate((form) => {
        const ev = new Event('submit', { cancelable: true, bubbles: true })
        form.dispatchEvent(ev)
        return ev.defaultPrevented
      })
      expect(prevented).toBe(true)
    },
  },
  {
    slug: 'coaching',
    locale: 'en',
    path: '/en/coaching.html',
    titleNeedle: 'Private Dance',
    canonicalCheck: (c) => Boolean(c?.includes('/en/coaching.html')),
    waitReveal: false,
    interactions: async (page) => {
      await expect(page.locator('#coachingForm')).toHaveCount(1)
      await expect(page.locator('main.sl-coaching')).toBeVisible()
    },
  },
]

const rows: Array<{
  slug: string
  locale: string
  viewport: number
  diffPixels: number
  seoTitleOk: boolean
  canonicalOk: boolean
}> = []

function loadPng(filePath: string): PNG {
  return PNG.sync.read(fs.readFileSync(filePath))
}

for (const pageDef of PAGE_DEFS) {
  test(`${pageDef.locale} ${pageDef.slug} interactions`, async ({ page }) => {
    if (pageDef.slug === 'coaching') await blockAcademyApi(page)
    await page.goto(pageDef.path, { waitUntil: 'load', timeout: 120_000 })
    await waitStudioReady(page, pageDef.waitReveal, pageDef.slug)
    await pageDef.interactions(page)
  })

  for (const width of VIEWPORTS) {
    test(`${pageDef.locale} ${pageDef.slug} @ ${width}px pixel diff`, async ({ page }) => {
      if (pageDef.slug === 'about') test.setTimeout(240_000)
      if (pageDef.slug === 'coaching') await blockAcademyApi(page)
      const baselineFile = path.join(
        baselineRoot,
        pageDef.locale,
        pageDef.slug,
        `${width}px.png`,
      )
      expect(fs.existsSync(baselineFile), `baseline missing: ${baselineFile}`).toBe(true)

      await page.setViewportSize({ width, height: heightForWidth(width) })
      await page.goto(pageDef.path, { waitUntil: 'load', timeout: 120_000 })
      await waitStudioReady(page, pageDef.waitReveal, pageDef.slug)

      const title = await page.title()
      const seoTitleOk = title.includes(pageDef.titleNeedle)
      const canonical = await page.locator('link[rel="canonical"]').getAttribute('href')
      const canonicalOk = pageDef.canonicalCheck(canonical)

      const expected = loadPng(baselineFile)
      const actualBuf =
        pageDef.slug === 'about'
          ? await captureFullDocumentScreenshot(page)
          : await page.screenshot({ fullPage: true, animations: 'disabled', timeout: 90_000 })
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

      rows.push({
        slug: pageDef.slug,
        locale: pageDef.locale,
        viewport: width,
        diffPixels,
        seoTitleOk,
        canonicalOk,
      })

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