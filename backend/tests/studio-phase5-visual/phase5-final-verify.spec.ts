import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const reportPath = path.resolve(
  __dirname,
  '../../../docs/nextjs-migration/phase5/final-verify-report.json',
)
const studioRoot = path.resolve(__dirname, '../../../seham-studio')

type PageDef = {
  path: string
  sourceFile: string
  locale: 'ar' | 'en'
  titleNeedle: string
  langSwitchHref: string
  langSwitchExpectPath: string
  langSwitchExpectTitle: string
  htmlDir: 'rtl' | 'ltr'
}

const PAGES: PageDef[] = [
  {
    path: '/',
    sourceFile: 'index.html',
    locale: 'ar',
    titleNeedle: 'سهام لاتينو',
    langSwitchHref: 'en/index.html',
    langSwitchExpectPath: '/en/index.html',
    langSwitchExpectTitle: 'Seham Latino',
    htmlDir: 'rtl',
  },
  {
    path: '/en/',
    sourceFile: 'en/index.html',
    locale: 'en',
    titleNeedle: 'Seham Latino',
    langSwitchHref: '../index.html',
    langSwitchExpectPath: '/index.html',
    langSwitchExpectTitle: 'سهام لاتينو',
    htmlDir: 'ltr',
  },
]

function sha256(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex')
}

for (const p of PAGES) {
  test(`final verify ${p.path}`, async ({ page }) => {
    const consoleErrors: string[] = []
    const failedAssets: Array<{ url: string; status: number }> = []

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text())
    })
    page.on('response', (res) => {
      const url = res.url()
      if (res.status() >= 400 && /\.(css|js|png|jpg|webp|svg|woff2?|mp4)(\?|$)/i.test(url)) {
        failedAssets.push({ url, status: res.status() })
      }
    })

    const res = await page.goto(p.path, { waitUntil: 'load', timeout: 120_000 })
    expect(res?.status()).toBe(200)

    const htmlSha256MatchesSource =
      sha256(Buffer.from(await res!.body())) === sha256(fs.readFileSync(path.join(studioRoot, p.sourceFile)))

    const apiRes = await page.waitForResponse(
      (r) => r.url().includes('/api/academy/v1/courses') && r.status() < 500,
      { timeout: 60_000 },
    )
    expect(apiRes.ok()).toBe(true)

    await page
      .waitForFunction(
        () => !document.documentElement.classList.contains('is-preloading'),
        { timeout: 5_000 },
      )
      .catch(() => undefined)
    await page.evaluate(() => document.fonts?.ready)
    await page.waitForTimeout(500)

    expect(await page.locator('html').getAttribute('dir')).toBe(p.htmlDir)
    expect(await page.locator('header.site-header').isVisible()).toBe(true)
    expect(await page.locator('footer.sl-footer').isVisible()).toBe(true)
    expect(await page.locator('body.page-index').count()).toBe(1)
    expect(await page.locator('[data-academy-featured], .academy-flagship').count()).toBeGreaterThan(0)
    expect(await page.locator('video.academy-flagship-video, .academy-flagship-video').count()).toBeGreaterThan(0)

    const canonical = (await page.locator('link[rel="canonical"]').getAttribute('href')) ?? ''
    expect(canonical.length).toBeGreaterThan(0)
    expect(await page.locator('link[hreflang="ar"]').count()).toBeGreaterThan(0)
    expect(await page.locator('link[hreflang="en"]').count()).toBeGreaterThan(0)

    await page.locator('button.menu-trigger').click()
    expect(await page.locator('#sl-menu').evaluate((el) => (el as HTMLDialogElement).open)).toBe(true)
    await page.keyboard.press('Escape')

    const langLink = page.locator(`header a.language[href="${p.langSwitchHref}"]`)
    await Promise.all([
      page.waitForURL((url) => url.pathname === p.langSwitchExpectPath, { timeout: 15_000 }),
      langLink.click(),
    ])
    expect((await page.title()).includes(p.langSwitchExpectTitle)).toBe(true)

    expect(htmlSha256MatchesSource).toBe(true)
    expect(
      await page.evaluate(
        () => typeof (window as unknown as { SehamAcademyApi?: unknown }).SehamAcademyApi === 'object',
      ),
    ).toBe(true)
    expect(failedAssets).toEqual([])
    expect(
      consoleErrors.filter(
        (e) => !/favicon|401 \(Unauthorized\)|auth\/me|Failed to load resource|googleapis|gstatic/i.test(e),
      ),
    ).toEqual([])
  })
}

test.afterAll(() => {
  fs.mkdirSync(path.dirname(reportPath), { recursive: true })
  fs.writeFileSync(
    reportPath,
    JSON.stringify({ verifiedAt: new Date().toISOString(), pages: PAGES.map((p) => p.path) }, null, 2),
  )
})