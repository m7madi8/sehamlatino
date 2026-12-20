import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const reportPath = path.resolve(
  __dirname,
  '../../../docs/nextjs-migration/phase3/final-verify-report.json',
)

type PageDef = {
  path: string
  locale: 'ar' | 'en'
  slug: string
  titleNeedle: string
  descNeedle: string
  canonicalSuffix: string
  hreflangSelf: string
  hreflangAlt: string
  langSwitchHref: string
  langSwitchExpectPath: string
  langSwitchExpectTitle: string
  mainNeedle: string
  htmlDir: 'rtl' | 'ltr'
}

const PAGES: PageDef[] = [
  {
    path: '/about.html',
    locale: 'ar',
    slug: 'about',
    titleNeedle: 'قصتي',
    descNeedle: 'قصة سهام',
    canonicalSuffix: 'about.html',
    hreflangSelf: 'about.html',
    hreflangAlt: 'en/about.html',
    langSwitchHref: 'en/about.html',
    langSwitchExpectPath: '/en/about.html',
    langSwitchExpectTitle: 'My Story',
    mainNeedle: 'البدايات',
    htmlDir: 'rtl',
  },
  {
    path: '/en/about.html',
    locale: 'en',
    slug: 'about',
    titleNeedle: 'My Story',
    descNeedle: 'Seham Atallah',
    canonicalSuffix: 'en/about.html',
    hreflangSelf: 'about.html',
    hreflangAlt: 'en/about.html',
    langSwitchHref: '../about.html',
    langSwitchExpectPath: '/about.html',
    langSwitchExpectTitle: 'قصتي',
    mainNeedle: 'beginnings',
    htmlDir: 'ltr',
  },
  {
    path: '/classes.html',
    locale: 'ar',
    slug: 'classes',
    titleNeedle: 'حصص',
    descNeedle: 'حيفا',
    canonicalSuffix: 'classes.html',
    hreflangSelf: 'classes.html',
    hreflangAlt: 'en/classes.html',
    langSwitchHref: 'en/classes.html',
    langSwitchExpectPath: '/en/classes.html',
    langSwitchExpectTitle: 'Classes',
    mainNeedle: 'حيفا',
    htmlDir: 'rtl',
  },
  {
    path: '/en/classes.html',
    locale: 'en',
    slug: 'classes',
    titleNeedle: 'Classes',
    descNeedle: 'Haifa',
    canonicalSuffix: 'en/classes.html',
    hreflangSelf: 'classes.html',
    hreflangAlt: 'en/classes.html',
    langSwitchHref: '../classes.html',
    langSwitchExpectPath: '/classes.html',
    langSwitchExpectTitle: 'حصص',
    mainNeedle: 'Haifa',
    htmlDir: 'ltr',
  },
  {
    path: '/coaching.html',
    locale: 'ar',
    slug: 'coaching',
    titleNeedle: 'دروس',
    descNeedle: 'خاصة',
    canonicalSuffix: 'coaching.html',
    hreflangSelf: 'coaching.html',
    hreflangAlt: 'en/coaching.html',
    langSwitchHref: 'en/coaching.html',
    langSwitchExpectPath: '/en/coaching.html',
    langSwitchExpectTitle: 'Private Dance',
    mainNeedle: 'استمارة',
    htmlDir: 'rtl',
  },
  {
    path: '/en/coaching.html',
    locale: 'en',
    slug: 'coaching',
    titleNeedle: 'Private Dance',
    descNeedle: 'Private Bachata',
    canonicalSuffix: 'en/coaching.html',
    hreflangSelf: 'coaching.html',
    hreflangAlt: 'en/coaching.html',
    langSwitchHref: '../coaching.html',
    langSwitchExpectPath: '/coaching.html',
    langSwitchExpectTitle: 'دروس',
    mainNeedle: 'استمارة',
    htmlDir: 'rtl',
  },
]

type VerifyRow = {
  path: string
  httpOk: boolean
  contentOk: boolean
  headerOk: boolean
  footerOk: boolean
  menuOpensOk: boolean
  langSwitchOk: boolean
  interactionOk: boolean
  seo: {
    titleOk: boolean
    descriptionOk: boolean
    canonicalOk: boolean
    robotsOk: boolean
    hreflangOk: boolean
  }
  consoleErrors: string[]
  failedAssetRequests: Array<{ url: string; status: number }>
}

const rows: VerifyRow[] = []

async function waitStudioChrome(page: import('@playwright/test').Page) {
  await page.evaluate(() => document.fonts?.ready)
  await page
    .waitForFunction(
      () => !document.documentElement.classList.contains('is-preloading'),
      { timeout: 5_000 },
    )
    .catch(() => undefined)
  await page
    .waitForFunction(
      () => {
        const lines = [...document.querySelectorAll('.reveal-line')]
        if (lines.length === 0) return true
        return lines.every((el) => el.classList.contains('is-visible'))
      },
      { timeout: 10_000 },
    )
    .catch(() => undefined)
  await page.waitForTimeout(200)
}

for (const p of PAGES) {
  test(`final verify ${p.path}`, async ({ page }) => {
    const consoleErrors: string[] = []
    const failedAssetRequests: Array<{ url: string; status: number }> = []

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text())
    })
    page.on('response', (res) => {
      const url = res.url()
      const status = res.status()
      if (status >= 400 && /\.(css|js|png|jpg|jpeg|webp|svg|woff2?)(\?|$)/i.test(url)) {
        failedAssetRequests.push({ url, status })
      }
    })

    const res = await page.goto(p.path, { waitUntil: 'load', timeout: 120_000 })
    expect(res?.status(), 'HTTP').toBe(200)
    await waitStudioChrome(page)

    const htmlDir = await page.locator('html').getAttribute('dir')
    expect(htmlDir).toBe(p.htmlDir)

    const headerOk = await page.locator('header.site-header').isVisible()
    const footerOk = await page.locator('footer.sl-footer').isVisible()
    const mainText = await page.locator('#main-content').evaluate((el) => el.textContent ?? '')
    const contentOk = mainText.toLowerCase().includes(p.mainNeedle.toLowerCase())

    const title = await page.title()
    const description =
      (await page.locator('meta[name="description"]').getAttribute('content')) ?? ''
    const canonical =
      (await page.locator('link[rel="canonical"]').getAttribute('href')) ?? ''
    const robots = (await page.locator('meta[name="robots"]').getAttribute('content')) ?? ''
    const hrefAr = await page.locator('link[hreflang="ar"]').getAttribute('href')
    const hrefEn = await page.locator('link[hreflang="en"]').getAttribute('href')

    const seo = {
      titleOk: title.includes(p.titleNeedle),
      descriptionOk: description.toLowerCase().includes(p.descNeedle.toLowerCase()),
      canonicalOk: canonical.includes(p.canonicalSuffix),
      robotsOk: /index,\s*follow/i.test(robots),
      hreflangOk: Boolean(
        hrefAr?.includes(p.hreflangSelf) && hrefEn?.includes(p.hreflangAlt),
      ),
    }

    await page.locator('button.menu-trigger').click()
    const menuOpensOk = await page.locator('#sl-menu').evaluate(
      (el) => (el as HTMLDialogElement).open,
    )
    await page.keyboard.press('Escape')

    const langLink = page.locator(`header a.language[href="${p.langSwitchHref}"]`)
    await expect(langLink).toBeVisible()
    await Promise.all([
      page.waitForURL((url) => url.pathname === p.langSwitchExpectPath, { timeout: 15_000 }),
      langLink.click(),
    ])
    await page.waitForLoadState('load')
    const langSwitchOk = (await page.title()).includes(p.langSwitchExpectTitle)
    await page.goto(p.path, { waitUntil: 'load' })
    await waitStudioChrome(page)

    let interactionOk = true
    if (p.slug === 'about') {
      interactionOk = (await page.locator('section#beginnings, section.beginnings').count()) >= 1
    } else if (p.slug === 'classes') {
      interactionOk = (await page.locator('#main-content a[href]').count()) >= 1
    } else if (p.slug === 'coaching') {
      const form = page.locator('#coachingForm')
      interactionOk = (await form.count()) === 1
      const apiReady = await page.evaluate(
        () => typeof (window as unknown as { SehamAcademyApi?: unknown }).SehamAcademyApi === 'object',
      )
      interactionOk &&= apiReady
      const prevented = await form.evaluate((f) => {
        const ev = new Event('submit', { cancelable: true, bubbles: true })
        f.dispatchEvent(ev)
        return ev.defaultPrevented
      })
      interactionOk &&= prevented
    }

    const row: VerifyRow = {
      path: p.path,
      httpOk: true,
      contentOk,
      headerOk,
      footerOk,
      menuOpensOk,
      langSwitchOk,
      interactionOk,
      seo,
      consoleErrors: [...new Set(consoleErrors)],
      failedAssetRequests,
    }
    rows.push(row)

    expect(contentOk).toBe(true)
    expect(headerOk).toBe(true)
    expect(footerOk).toBe(true)
    expect(menuOpensOk).toBe(true)
    expect(langSwitchOk).toBe(true)
    expect(interactionOk).toBe(true)
    expect(seo.titleOk).toBe(true)
    expect(seo.descriptionOk).toBe(true)
    expect(seo.canonicalOk).toBe(true)
    expect(seo.robotsOk).toBe(true)
    expect(seo.hreflangOk).toBe(true)
    expect(failedAssetRequests).toEqual([])
    expect(consoleErrors.filter((e) => !/favicon/i.test(e))).toEqual([])
  })
}

test.afterAll(() => {
  fs.mkdirSync(path.dirname(reportPath), { recursive: true })
  fs.writeFileSync(reportPath, JSON.stringify({ verifiedAt: new Date().toISOString(), rows }, null, 2))
})