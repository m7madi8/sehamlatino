import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const reportPath = path.resolve(
  __dirname,
  '../../../docs/nextjs-migration/phase6/final-verify-report.json',
)
const studioRoot = path.resolve(__dirname, '../../../seham-studio')

type PageDef = {
  path: string
  sourceFile: string
  kind: 'account' | 'register'
  htmlDir: 'rtl' | 'ltr'
  langSwitchHref: string
  langSwitchExpectPath: string
}

const PAGES: PageDef[] = [
  {
    path: '/account.html',
    sourceFile: 'account.html',
    kind: 'account',
    htmlDir: 'rtl',
    langSwitchHref: 'en/account.html',
    langSwitchExpectPath: '/en/account.html',
  },
  {
    path: '/en/account.html',
    sourceFile: 'en/account.html',
    kind: 'account',
    htmlDir: 'ltr',
    langSwitchHref: '../account.html',
    langSwitchExpectPath: '/account.html',
  },
  {
    path: '/register.html',
    sourceFile: 'register.html',
    kind: 'register',
    htmlDir: 'rtl',
    langSwitchHref: 'en/register.html',
    langSwitchExpectPath: '/en/register.html',
  },
  {
    path: '/en/register.html',
    sourceFile: 'en/register.html',
    kind: 'register',
    htmlDir: 'ltr',
    langSwitchHref: '../register.html',
    langSwitchExpectPath: '/register.html',
  },
]

function sha256(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex')
}

for (const p of PAGES) {
  test(`final verify ${p.path}`, async ({ page, request }) => {
    const failedAssets: Array<{ url: string; status: number }> = []
    page.on('response', (res) => {
      const url = res.url()
      if (res.status() >= 400 && /\.(css|js|png|jpg|webp|svg|woff2?)(\?|$)/i.test(url)) {
        failedAssets.push({ url, status: res.status() })
      }
    })

    const res = await page.goto(p.path, { waitUntil: 'load', timeout: 120_000 })
    expect(res?.status()).toBe(200)

    const htmlSha256MatchesSource =
      sha256(Buffer.from(await res!.body())) === sha256(fs.readFileSync(path.join(studioRoot, p.sourceFile)))

    expect(await page.locator('html').getAttribute('dir')).toBe(p.htmlDir)
    expect((await page.locator('meta[name="robots"]').getAttribute('content')) ?? '').toMatch(/noindex/i)

    if (p.kind === 'account') {
      await page.waitForSelector('[data-academy-auth-built="1"]', { timeout: 60_000 })
      await page
        .waitForResponse((r) => r.url().includes('/api/academy/v1/auth/me'), { timeout: 15_000 })
        .catch(() => undefined)
      await expect(page.locator('.academy-auth-panel input[name="email"]:not([disabled])').first()).toBeVisible()
      await expect(page.locator('.academy-auth-panel input[name="email"][disabled]')).toBeHidden()

      const navBadge = page.locator('[data-academy-nav]')
      await expect(navBadge).toBeHidden()

      const googleHref = await page.evaluate(() => {
        const api = (
          window as unknown as { SehamAcademyApi?: { googleStartUrl: (n?: string) => string } }
        ).SehamAcademyApi
        return api ? api.googleStartUrl('/account.html') : ''
      })
      expect(googleHref).toMatch(/\/api\/academy\/v1\/auth\/google/)
      expect(googleHref).toContain('next=')

      const googleLink = page.locator('.academy-auth-panel a.text-link[href*="/auth/google"]')
      await expect(googleLink).toHaveCount(1)

      const meRes = await request.get('/api/academy/v1/auth/me')
      expect(meRes.status()).toBe(401)

      const loginRes = await request.post('/api/academy/v1/auth/login', {
        data: { email: 'phase6-no-user@invalid.sehamlatino.test', password: 'not-a-real-password-xyz' },
      })
      expect([400, 401, 403]).toContain(loginRes.status())

      const registerRes = await request.post('/api/academy/v1/auth/register', {
        data: {
          firstName: 'x',
          lastName: 'y',
          email: 'not-an-email',
          password: 'short',
          preferredLanguage: 'ar',
        },
      })
      expect(registerRes.status()).toBeGreaterThanOrEqual(400)
      expect(registerRes.status()).toBeLessThan(500)

    } else {
      expect(await page.locator('body.page-register').count()).toBe(1)
      expect(await page.locator('#registrationForm').count()).toBe(1)
      await expect(page.locator('[data-academy-auth-built]')).toHaveCount(0)
    }

    expect(htmlSha256MatchesSource).toBe(true)
    if (p.kind === 'account') {
      expect(
        await page.evaluate(
          () => typeof (window as unknown as { SehamAcademyApi?: unknown }).SehamAcademyApi === 'object',
        ),
      ).toBe(true)
    }

    await page.goto(p.path, { waitUntil: 'load' })
    const langLink = page.locator(`header a.language[href="${p.langSwitchHref}"]`)
    await Promise.all([
      page.waitForURL((url) => url.pathname === p.langSwitchExpectPath, { timeout: 15_000 }),
      langLink.click(),
    ])
    expect(failedAssets).toEqual([])
  })
}

test.afterAll(() => {
  fs.mkdirSync(path.dirname(reportPath), { recursive: true })
  fs.writeFileSync(
    reportPath,
    JSON.stringify({ verifiedAt: new Date().toISOString(), pages: PAGES.map((p) => p.path) }, null, 2),
  )
})