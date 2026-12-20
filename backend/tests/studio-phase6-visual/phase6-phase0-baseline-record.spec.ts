import { test, expect, devices } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '../../..')
const reportPath = path.join(repoRoot, 'docs/nextjs-migration/phase6/phase0-baseline-record.json')
const baselineRoot = path.join(repoRoot, 'docs/nextjs-migration/phase0/screenshots')

const VIEWPORTS = [375, 768, 1280, 1440] as const

const PAGES: Array<{ slug: string; locale: 'ar' | 'en'; path: string }> = [
  { slug: 'account', locale: 'ar', path: '/account.html' },
  { slug: 'account', locale: 'en', path: '/en/account.html' },
  { slug: 'register', locale: 'ar', path: '/register.html' },
  { slug: 'register', locale: 'en', path: '/en/register.html' },
]

type Row = {
  slug: string
  locale: string
  viewport: number
  diffPixels: number
  apiNote: string
}

const rows: Row[] = []

function heightForWidth(width: number): number {
  if (width <= 375) return 1200
  if (width <= 768) return 1400
  return 1200
}

function collectApiNote(requests: string[]): string {
  const bits: string[] = []
  if (requests.some((u) => u.includes('/auth/me') && u.includes('401'))) bits.push('401 /auth/me')
  if (requests.some((u) => u.includes('/auth/me') && !u.includes('401'))) bits.push('200 /auth/me')
  if (requests.some((u) => u.includes('/auth/login'))) bits.push('auth/login')
  return bits.join('; ') || 'no auth traffic'
}

for (const pageDef of PAGES) {
  for (const width of VIEWPORTS) {
    test(`${pageDef.locale}/${pageDef.slug} @ ${width}px vs Phase 0 (hydrated, record)`, async ({
      page,
    }) => {
      const apiLog: string[] = []
      page.on('response', (res) => {
        const url = res.url()
        if (url.includes('/api/academy/v1/auth')) {
          apiLog.push(`${res.status()} ${url.split('/api/academy/v1')[1]?.split('?')[0]}`)
        }
      })

      await page.setViewportSize({ width, height: heightForWidth(width) })
      await page.goto(pageDef.path, { waitUntil: 'load', timeout: 120_000 })
      if (pageDef.slug === 'account') {
        await page
          .waitForSelector('[data-academy-auth-built="1"]', { timeout: 20_000 })
          .catch(() => undefined)
        await page.waitForResponse((r) => r.url().includes('/auth/me'), { timeout: 5_000 }).catch(() => undefined)
      }
      await page.waitForTimeout(800)

      const live = PNG.sync.read(
        await page.screenshot({ fullPage: true, animations: 'disabled' }),
      )
      const basePath = path.join(baselineRoot, pageDef.locale, pageDef.slug, `${width}px.png`)
      if (!fs.existsSync(basePath)) {
        rows.push({
          slug: pageDef.slug,
          locale: pageDef.locale,
          viewport: width,
          diffPixels: -1,
          apiNote: `missing baseline ${basePath}`,
        })
        return
      }
      const baseline = PNG.sync.read(fs.readFileSync(basePath))
      let diffPixels = -1
      if (live.width === baseline.width && live.height === baseline.height) {
        diffPixels = pixelmatch(live.data, baseline.data, undefined, live.width, live.height, {
          threshold: 0.1,
        })
      } else {
        diffPixels = Number.MAX_SAFE_INTEGER
      }

      rows.push({
        slug: pageDef.slug,
        locale: pageDef.locale,
        viewport: width,
        diffPixels,
        apiNote: collectApiNote(apiLog),
      })

      if (diffPixels > 250) {
        test.info().annotations.push({
          type: 'api-era-drift',
          description: `pixel diff ${diffPixels} (${rows[rows.length - 1].apiNote})`,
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
        context: 'Next + live Academy API vs Phase 0 PNG (static host, API 502). Record only.',
        rows,
      },
      null,
      2,
    ),
  )
})