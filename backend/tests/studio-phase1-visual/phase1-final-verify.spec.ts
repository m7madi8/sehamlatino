import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const reportPath = path.resolve(
  __dirname,
  '../../../docs/nextjs-migration/phase1/final-verify-report.json',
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
    path: '/privacy.html',
    locale: 'ar',
    slug: 'privacy',
    titleNeedle: 'سياسة الخصوصية',
    descNeedle: 'سياسة الخصوصية لموقع',
    canonicalSuffix: 'privacy.html',
    hreflangSelf: 'privacy.html',
    hreflangAlt: 'en/privacy.html',
    langSwitchHref: 'en/privacy.html',
    langSwitchExpectPath: '/en/privacy.html',
    langSwitchExpectTitle: 'Privacy Policy',
    mainNeedle: 'الخصوصية',
    htmlDir: 'rtl',
  },
  {
    path: '/en/privacy.html',
    locale: 'en',
    slug: 'privacy',
    titleNeedle: 'Privacy Policy',
    descNeedle: 'Privacy policy',
    canonicalSuffix: 'en/privacy.html',
    hreflangSelf: 'privacy.html',
    hreflangAlt: 'en/privacy.html',
    langSwitchHref: '../privacy.html',
    langSwitchExpectPath: '/privacy.html',
    langSwitchExpectTitle: 'سياسة الخصوصية',
    mainNeedle: 'your information',
    htmlDir: 'ltr',
  },
  {
    path: '/accessibility.html',
    locale: 'ar',
    slug: 'accessibility',
    titleNeedle: 'إمكانية الوصول',
    descNeedle: 'إمكانية الوصول',
    canonicalSuffix: 'accessibility.html',
    hreflangSelf: 'accessibility.html',
    hreflangAlt: 'en/accessibility.html',
    langSwitchHref: 'en/accessibility.html',
    langSwitchExpectPath: '/en/accessibility.html',
    langSwitchExpectTitle: 'Accessibility',
    mainNeedle: 'الوصول',
    htmlDir: 'rtl',
  },
  {
    path: '/en/accessibility.html',
    locale: 'en',
    slug: 'accessibility',
    titleNeedle: 'Accessibility',
    descNeedle: 'Accessibility',
    canonicalSuffix: 'en/accessibility.html',
    hreflangSelf: 'accessibility.html',
    hreflangAlt: 'en/accessibility.html',
    langSwitchHref: '../accessibility.html',
    langSwitchExpectPath: '/accessibility.html',
    langSwitchExpectTitle: 'إمكانية الوصول',
    mainNeedle: 'Accessibility',
    htmlDir: 'ltr',
  },
  {
    path: '/faq.html',
    locale: 'ar',
    slug: 'faq',
    titleNeedle: 'الأسئلة الشائعة',
    descNeedle: 'باتشاتا',
    canonicalSuffix: 'faq.html',
    hreflangSelf: 'faq.html',
    hreflangAlt: 'en/faq.html',
    langSwitchHref: 'en/faq.html',
    langSwitchExpectPath: '/en/faq.html',
    langSwitchExpectTitle: 'FAQ',
    mainNeedle: 'سؤال',
    htmlDir: 'rtl',
  },
  {
    path: '/en/faq.html',
    locale: 'en',
    slug: 'faq',
    titleNeedle: 'FAQ',
    descNeedle: 'Bachata',
    canonicalSuffix: 'en/faq.html',
    hreflangSelf: 'faq.html',
    hreflangAlt: 'en/faq.html',
    langSwitchHref: '../faq.html',
    langSwitchExpectPath: '/faq.html',
    langSwitchExpectTitle: 'الأسئلة الشائعة',
    mainNeedle: 'Frequently asked',
    htmlDir: 'ltr',
  },
]

type VerifyRow = {
  path: string
  httpImplicitOk: boolean
  contentOk: boolean
  headerOk: boolean
  footerOk: boolean
  menuOpensOk: boolean
  langSwitchOk: boolean
  footerPrivacyLinkOk: boolean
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

for (const p of PAGES) {
  test(`final verify ${p.path}`, async ({ page }) => {
    const consoleErrors: string[] = []
    const failedAssetRequests: Array<{ url: string; status: number }> = []

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text())
      }
    })
    page.on('response', (res) => {
      const url = res.url()
      const status = res.status()
      if (status >= 400 && /\.(css|js|png|jpg|jpeg|webp|svg|woff2?)(\?|$)/i.test(url)) {
        failedAssetRequests.push({ url, status })
      }
    })

    const res = await page.goto(p.path, { waitUntil: 'load', timeout: 120_000 })
    expect(res?.status(), 'HTTP status').toBe(200)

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

    const htmlDir = await page.locator('html').getAttribute('dir')
    expect(htmlDir).toBe(p.htmlDir)

    const headerOk = await page.locator('header.site-header').isVisible()
    const footerOk = await page.locator('footer.sl-footer').isVisible()
    const mainText = await page.locator('#main-content').evaluate((el) => el.textContent ?? '')
    const contentOk = mainText.includes(p.mainNeedle)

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

    const menuTrigger = page.locator('button.menu-trigger')
    await menuTrigger.click()
    const menuOpensOk = await page.locator('dialog.sl-menu[open]').isVisible().catch(() => false)
      ? true
      : await page.locator('#sl-menu').evaluate((el) => (el as HTMLDialogElement).open)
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

    const privacyFooter = page.locator('footer a[href*="privacy.html"]').first()
    const footerPrivacyLinkOk = (await privacyFooter.count()) > 0

    const row: VerifyRow = {
      path: p.path,
      httpImplicitOk: true,
      contentOk,
      headerOk,
      footerOk,
      menuOpensOk,
      langSwitchOk,
      footerPrivacyLinkOk,
      seo,
      consoleErrors: [...new Set(consoleErrors)],
      failedAssetRequests,
    }
    rows.push(row)

    expect(contentOk, 'main content needle').toBe(true)
    expect(headerOk).toBe(true)
    expect(footerOk).toBe(true)
    expect(menuOpensOk, 'mobile menu should open').toBe(true)
    expect(langSwitchOk, 'language switch').toBe(true)
    expect(seo.titleOk).toBe(true)
    expect(seo.descriptionOk).toBe(true)
    expect(seo.canonicalOk).toBe(true)
    expect(seo.robotsOk).toBe(true)
    expect(seo.hreflangOk).toBe(true)
    expect(failedAssetRequests, 'CSS/JS/image 4xx').toEqual([])
    expect(consoleErrors.filter((e) => !/favicon/i.test(e)), 'console errors').toEqual([])
  })
}

test.afterAll(() => {
  fs.mkdirSync(path.dirname(reportPath), { recursive: true })
  fs.writeFileSync(
    reportPath,
    JSON.stringify({ verifiedAt: new Date().toISOString(), rows }, null, 2),
  )
})