import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const reportPath = path.resolve(
  __dirname,
  '../../../docs/nextjs-migration/phase4/final-verify-report.json',
)
const studioRoot = path.resolve(__dirname, '../../../seham-studio')

type PageDef = {
  path: string
  locale: 'ar' | 'en'
  slug: string
  sourceFile: string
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
  apiPathNeedle: string
}

const PAGES: PageDef[] = [
  {
    path: '/courses.html',
    locale: 'ar',
    slug: 'courses',
    sourceFile: 'courses.html',
    titleNeedle: 'الكورسات',
    descNeedle: 'كورسات',
    canonicalSuffix: 'courses.html',
    hreflangSelf: 'courses.html',
    hreflangAlt: 'en/courses.html',
    langSwitchHref: 'en/courses.html',
    langSwitchExpectPath: '/en/courses.html',
    langSwitchExpectTitle: 'Courses',
    mainNeedle: 'الكورسات',
    htmlDir: 'rtl',
    apiPathNeedle: '/api/academy/v1/courses',
  },
  {
    path: '/en/courses.html',
    locale: 'en',
    slug: 'courses',
    sourceFile: 'en/courses.html',
    titleNeedle: 'Courses',
    descNeedle: 'programs',
    canonicalSuffix: 'en/courses.html',
    hreflangSelf: 'courses.html',
    hreflangAlt: 'en/courses.html',
    langSwitchHref: '../courses.html',
    langSwitchExpectPath: '/courses.html',
    langSwitchExpectTitle: 'الكورسات',
    mainNeedle: 'Programs',
    htmlDir: 'ltr',
    apiPathNeedle: '/api/academy/v1/courses',
  },
  {
    path: '/online-course.html',
    locale: 'ar',
    slug: 'online-course',
    sourceFile: 'online-course.html',
    titleNeedle: 'باتشاتا',
    descNeedle: 'أونلاين',
    canonicalSuffix: 'online-course.html',
    hreflangSelf: 'online-course.html',
    hreflangAlt: 'en/online-course.html',
    langSwitchHref: 'en/online-course.html',
    langSwitchExpectPath: '/en/online-course.html',
    langSwitchExpectTitle: 'Bachata Lady Style',
    mainNeedle: 'course-page',
    htmlDir: 'rtl',
    apiPathNeedle: '/api/academy/v1/courses/bachata-lady-style',
  },
  {
    path: '/en/online-course.html',
    locale: 'en',
    slug: 'online-course',
    sourceFile: 'en/online-course.html',
    titleNeedle: 'Bachata Lady Style',
    descNeedle: 'Online Bachata',
    canonicalSuffix: 'en/online-course.html',
    hreflangSelf: 'online-course.html',
    hreflangAlt: 'en/online-course.html',
    langSwitchHref: '../online-course.html',
    langSwitchExpectPath: '/online-course.html',
    langSwitchExpectTitle: 'باتشاتا',
    mainNeedle: 'course-page',
    htmlDir: 'ltr',
    apiPathNeedle: '/api/academy/v1/courses/bachata-lady-style',
  },
]

type VerifyRow = {
  path: string
  htmlSha256MatchesSource: boolean
  httpOk: boolean
  apiIntegrationOk: boolean
  apiStatus?: number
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

function sha256(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex')
}

async function waitStudioChrome(page: import('@playwright/test').Page) {
  await page
    .waitForFunction(
      () => !document.documentElement.classList.contains('is-preloading'),
      { timeout: 5_000 },
    )
    .catch(() => undefined)
  await page.evaluate(() => document.fonts?.ready)
  await page.waitForTimeout(300)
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
      if (status >= 400 && /\.(css|js|png|jpg|jpeg|webp|svg|woff2?|mp4)(\?|$)/i.test(url)) {
        failedAssetRequests.push({ url, status })
      }
    })

    const apiResponsePromise = page.waitForResponse(
      (r) => r.url().includes(p.apiPathNeedle.split('?')[0]),
      { timeout: 30_000 },
    )

    const res = await page.goto(p.path, { waitUntil: 'load', timeout: 120_000 })
    expect(res?.status(), 'HTTP').toBe(200)

    const bodyBuf = Buffer.from(await res!.body())
    const sourceBuf = fs.readFileSync(path.join(studioRoot, p.sourceFile))
    const htmlSha256MatchesSource = sha256(bodyBuf) === sha256(sourceBuf)

    const apiRes = await apiResponsePromise
    const apiStatus = apiRes.status()

    await waitStudioChrome(page)

    const headerOk = await page.locator('header.site-header').isVisible()
    const footerOk = await page.locator('footer.sl-footer').isVisible()
    const mainText = await page.locator('#main-content').evaluate((el) => el.textContent ?? '')
    const mainClass = (await page.locator('#main-content').getAttribute('class')) ?? ''
    const hasCoursesSection =
      p.slug === 'courses' && (await page.locator('[data-academy-courses-section]').count()) > 0
    const hasCoursePage = p.slug === 'online-course' && mainClass.includes('course-page')
    const contentOk =
      mainText.toLowerCase().includes(p.mainNeedle.toLowerCase()) ||
      mainClass.includes(p.mainNeedle) ||
      hasCoursesSection ||
      hasCoursePage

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

    const apiReady = await page.evaluate(
      () => typeof (window as unknown as { SehamAcademyApi?: unknown }).SehamAcademyApi === 'object',
    )
    const apiIntegrationOk = apiRes.ok() && apiReady

    await page.locator('button.menu-trigger').click()
    const menuOpensOk = await page.locator('#sl-menu').evaluate(
      (el) => (el as HTMLDialogElement).open,
    )
    await page.keyboard.press('Escape')

    const langLink = page.locator(`header a.language[href="${p.langSwitchHref}"]`)
    await Promise.all([
      page.waitForURL((url) => url.pathname === p.langSwitchExpectPath, { timeout: 15_000 }),
      langLink.click(),
    ])
    const langSwitchOk = (await page.title()).includes(p.langSwitchExpectTitle)
    await page.goto(p.path, { waitUntil: 'load' })
    await waitStudioChrome(page)

    let interactionOk = true
    if (p.slug === 'courses') {
      interactionOk = (await page.locator('[data-academy-courses-section]').count()) === 1
      const cta = page.locator('[data-academy-courses-published] a.btn, .product-editorial a.btn').first()
      if ((await cta.count()) > 0) {
        const href = await cta.getAttribute('href')
        interactionOk &&= Boolean(href && href.includes('online-course'))
      }
    } else {
      interactionOk = (await page.locator('.academy-flagship-video, video.academy-flagship-video').count()) >= 1
      const enroll = page.locator('a[href*="checkout"], a[data-academy-enroll], .purchase a.btn').first()
      if ((await enroll.count()) > 0) {
        const href = await enroll.getAttribute('href')
        interactionOk &&= Boolean(href && !href.startsWith('http'))
      }
    }

    const row: VerifyRow = {
      path: p.path,
      htmlSha256MatchesSource,
      httpOk: true,
      apiIntegrationOk,
      apiStatus,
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

    expect(htmlSha256MatchesSource, 'response body must match seham-studio source bytes').toBe(true)
    expect(contentOk).toBe(true)
    expect(headerOk).toBe(true)
    expect(footerOk).toBe(true)
    expect(menuOpensOk).toBe(true)
    expect(langSwitchOk).toBe(true)
    expect(interactionOk).toBe(true)
    expect(apiIntegrationOk, `Academy API (${p.apiPathNeedle})`).toBe(true)
    expect(seo.titleOk).toBe(true)
    expect(seo.descriptionOk).toBe(true)
    expect(seo.canonicalOk).toBe(true)
    expect(seo.robotsOk).toBe(true)
    expect(seo.hreflangOk).toBe(true)
    expect(failedAssetRequests).toEqual([])
    expect(
      consoleErrors.filter(
        (e) => !/favicon|401 \(Unauthorized\)|auth\/me/i.test(e),
      ),
    ).toEqual([])
  })
}

test.afterAll(() => {
  fs.mkdirSync(path.dirname(reportPath), { recursive: true })
  fs.writeFileSync(reportPath, JSON.stringify({ verifiedAt: new Date().toISOString(), rows }, null, 2))
})