import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const reportPath = path.resolve(
  __dirname,
  '../../../docs/nextjs-migration/remaining/final-verify-report.json',
)
const studioRoot = path.resolve(__dirname, '../../../seham-studio')

type Slug = 'library' | 'lesson' | 'checkout' | 'gift' | 'redeem-gift'

type PageDef = {
  path: string
  sourceFile: string
  slug: Slug
  htmlDir: 'rtl' | 'ltr'
  bodyClassIncludes: string
  langSwitchHref?: string
  langSwitchExpectPath?: string
}

const PAGES: PageDef[] = [
  {
    path: '/library.html',
    sourceFile: 'library.html',
    slug: 'library',
    htmlDir: 'rtl',
    bodyClassIncludes: 'page-library',
    langSwitchHref: 'en/library.html',
    langSwitchExpectPath: '/en/library.html',
  },
  {
    path: '/en/library.html',
    sourceFile: 'en/library.html',
    slug: 'library',
    htmlDir: 'ltr',
    bodyClassIncludes: 'page-library',
    langSwitchHref: '../library.html',
    langSwitchExpectPath: '/library.html',
  },
  {
    path: '/lesson.html',
    sourceFile: 'lesson.html',
    slug: 'lesson',
    htmlDir: 'rtl',
    bodyClassIncludes: 'page-lesson',
    langSwitchHref: 'en/lesson.html',
    langSwitchExpectPath: '/en/lesson.html',
  },
  {
    path: '/en/lesson.html',
    sourceFile: 'en/lesson.html',
    slug: 'lesson',
    htmlDir: 'ltr',
    bodyClassIncludes: 'page-lesson',
    langSwitchHref: '../lesson.html',
    langSwitchExpectPath: '/lesson.html',
  },
  {
    path: '/checkout.html',
    sourceFile: 'checkout.html',
    slug: 'checkout',
    htmlDir: 'rtl',
    bodyClassIncludes: 'page-checkout',
    langSwitchHref: 'en/checkout.html',
    langSwitchExpectPath: '/en/checkout.html',
  },
  {
    path: '/en/checkout.html',
    sourceFile: 'en/checkout.html',
    slug: 'checkout',
    htmlDir: 'ltr',
    bodyClassIncludes: 'page-checkout',
    langSwitchHref: '../checkout.html',
    langSwitchExpectPath: '/checkout.html',
  },
  {
    path: '/gift.html',
    sourceFile: 'gift.html',
    slug: 'gift',
    htmlDir: 'rtl',
    bodyClassIncludes: 'page-gift',
    langSwitchHref: 'en/gift.html',
    langSwitchExpectPath: '/en/gift.html',
  },
  {
    path: '/en/gift.html',
    sourceFile: 'en/gift.html',
    slug: 'gift',
    htmlDir: 'ltr',
    bodyClassIncludes: 'page-gift',
    langSwitchHref: '../gift.html',
    langSwitchExpectPath: '/gift.html',
  },
  {
    path: '/redeem-gift.html',
    sourceFile: 'redeem-gift.html',
    slug: 'redeem-gift',
    htmlDir: 'rtl',
    bodyClassIncludes: 'page-gift',
  },
  {
    path: '/en/redeem-gift.html',
    sourceFile: 'en/redeem-gift.html',
    slug: 'redeem-gift',
    htmlDir: 'ltr',
    bodyClassIncludes: 'page-gift',
  },
]

function sha256(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex')
}

const results: Array<{ path: string; ok: boolean; sha256: boolean }> = []

for (const p of PAGES) {
  test(`final verify ${p.path}`, async ({ page, request }) => {
    const failedAssets: Array<{ url: string; status: number }> = []
    const playbackHits: number[] = []

    page.on('response', (res) => {
      const url = res.url()
      if (url.includes('/playback') && res.status() < 500) playbackHits.push(res.status())
      if (res.status() >= 400 && /\.(css|js|png|jpg|webp|svg|woff2?|mp4)(\?|$)/i.test(url)) {
        failedAssets.push({ url, status: res.status() })
      }
    })

    const res = await page.goto(p.path, { waitUntil: 'load', timeout: 120_000 })
    expect(res?.status()).toBe(200)

    const shaOk =
      sha256(Buffer.from(await res!.body())) === sha256(fs.readFileSync(path.join(studioRoot, p.sourceFile)))

    expect(await page.locator('html').getAttribute('dir')).toBe(p.htmlDir)
    expect((await page.locator('meta[name="robots"]').getAttribute('content')) ?? '').toMatch(/noindex/i)
    const canonical = (await page.locator('link[rel="canonical"]').getAttribute('href')) ?? ''
    expect(canonical.length).toBeGreaterThan(0)

    expect(await page.locator('body').getAttribute('class')).toContain(p.bodyClassIncludes)

    if (p.langSwitchHref && p.langSwitchExpectPath) {
      const langLink = page.locator(`header a.language[href="${p.langSwitchHref}"]`)
      if ((await langLink.count()) > 0) {
        await expect(langLink).toHaveAttribute('href', p.langSwitchHref)
        if (p.slug === 'checkout') {
          const alt = await request.get(p.langSwitchExpectPath)
          expect(alt.status()).toBe(200)
        } else {
          await langLink.click({ force: true })
          await page.waitForURL((url) => url.pathname === p.langSwitchExpectPath, { timeout: 20_000 })
          await page.goto(p.path, { waitUntil: 'load', timeout: 120_000 })
        }
      }
    }

    if (p.slug === 'library' || p.slug === 'lesson' || p.slug === 'checkout') {
      await page.waitForSelector('header.site-header', { timeout: 15_000 })
      expect(await page.locator('footer.sl-footer, footer').count()).toBeGreaterThan(0)
    }

    if (p.slug === 'library') {
      await page
        .waitForResponse((r) => r.url().includes('/auth/me'), { timeout: 60_000 })
        .catch(() => undefined)
      const libRes = await request.get('/api/academy/v1/me/library')
      expect(libRes.status()).toBe(401)
      expect(await page.locator('[data-academy-nav]').isHidden()).toBe(true)
    }

    if (p.slug === 'lesson') {
      expect(await page.locator('[data-academy-player]').count()).toBeGreaterThan(0)
      await page
        .waitForResponse((r) => r.url().includes('/auth/me'), { timeout: 60_000 })
        .catch(() => undefined)
      const playbackProbe = await request.get('/api/academy/v1/me/lessons/1/playback')
      expect(playbackProbe.status()).toBe(401)
      expect(playbackHits.every((s) => s === 401 || s === 403 || s === 404)).toBe(true)
    }

    if (p.slug === 'checkout') {
      await page.waitForSelector('[data-academy-checkout-submit]', {
        state: 'attached',
        timeout: 60_000,
      })
      expect(
        await page.evaluate(() => typeof (window as unknown as { SehamAcademyApi?: unknown }).SehamAcademyApi),
      ).toBe('object')
      await page
        .waitForResponse(
          (r) => r.url().includes('/api/academy/v1/courses/') && r.status() < 500,
          { timeout: 60_000 },
        )
        .catch(() => undefined)
      const origin = new URL(page.url()).origin
      const sessionsRes = await request.post('/api/academy/v1/checkout/sessions', {
        headers: {
          'Idempotency-Key': 'remaining-verify-probe',
          Origin: origin,
        },
        data: { courseSlug: 'bachata-lady-style', currency: 'ILS' },
      })
      expect(sessionsRes.status()).not.toBe(200)
      expect(sessionsRes.status()).toBeLessThan(500)
    }

    if (p.slug === 'gift') {
      expect(await page.locator('header.site-header').isVisible()).toBe(true)
    }

    if (p.slug === 'redeem-gift') {
      await page.waitForSelector('[data-gift-redeem-form]', { timeout: 15_000 })
      expect(
        await page.evaluate(() => typeof (window as unknown as { SehamAcademyApi?: unknown }).SehamAcademyApi),
      ).toBe('object')
      const redeemRes = await request.post('/api/academy/v1/me/gifts/redeem', {
        data: { code: 'PHASE7-INVALID-CODE-0000' },
      })
      expect(redeemRes.status()).toBe(401)
    }

    expect(shaOk).toBe(true)
    expect(failedAssets).toEqual([])

    results.push({ path: p.path, ok: true, sha256: shaOk })
  })
}

test.afterAll(() => {
  fs.mkdirSync(path.dirname(reportPath), { recursive: true })
  fs.writeFileSync(
    reportPath,
    JSON.stringify({ verifiedAt: new Date().toISOString(), pages: PAGES.map((p) => p.path), results }, null, 2),
  )
})