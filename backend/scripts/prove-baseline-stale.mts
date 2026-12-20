/**
 * Captures static + React with the same waits as about-classes-coaching pixel tests,
 * then diffs each against Phase 0 baseline PNGs.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, type Page } from 'playwright'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const baselineRoot = path.resolve(backendRoot, '../docs/nextjs-migration/phase0/screenshots')

const slug = process.env.SLUG ?? 'about'
const pathAr = process.env.PATH_AR ?? '/about.html'
const pathEn = process.env.PATH_EN ?? '/en/about.html'
const staticBase = process.env.PHASE0_STATIC_URL ?? 'http://127.0.0.1:3333'
const reactBase = process.env.REACT_URL ?? 'http://127.0.0.1:3080'
const VIEWPORTS = [375, 768, 1280, 1440] as const

function heightForWidth(width: number): number {
  if (width <= 375) return 812
  if (width <= 768) return 1024
  return 900
}

async function waitStudioReady(page: Page, waitReveal: boolean) {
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
  await page.evaluate(() => document.fonts.ready).catch(() => undefined)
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
  await page.waitForTimeout(1_200)
  await page.evaluate(() => window.scrollTo(0, 0)).catch(() => undefined)
}

async function capture(page: Page, urlPath: string, width: number, waitReveal: boolean) {
  await page.setViewportSize({ width, height: heightForWidth(width) })
  await page.goto(`${urlPath.startsWith('http') ? '' : ''}`, { waitUntil: 'load' }).catch(() => undefined)
}

async function shot(base: string, urlPath: string, width: number, waitReveal: boolean): Promise<PNG> {
  const browser = await chromium.launch()
  const page = await browser.newPage({ deviceScaleFactor: 1 })
  if (urlPath.includes('coaching') && base === reactBase) {
    await page.route('**/api/academy/v1/**', (route) => {
      route.fulfill({ status: 502, contentType: 'application/json', body: '{}' })
    })
  }
  await page.setViewportSize({ width, height: heightForWidth(width) })
  await page.goto(`${base}${urlPath}`, { waitUntil: 'load', timeout: 60_000 })
  await waitStudioReady(page, waitReveal)
  const buf =
    slug === 'about'
      ? await page.locator('body').screenshot({ animations: 'disabled' })
      : await page.screenshot({ fullPage: true, animations: 'disabled' })
  await browser.close()
  return PNG.sync.read(buf)
}

function diffPng(expected: PNG, actual: PNG): number {
  const height = Math.min(expected.height, actual.height)
  if (expected.width !== actual.width) return Number.MAX_SAFE_INTEGER
  const exp = new PNG({ width: expected.width, height })
  const act = new PNG({ width: actual.width, height })
  PNG.bitblt(expected, exp, 0, 0, expected.width, height, 0, 0)
  PNG.bitblt(actual, act, 0, 0, actual.width, height, 0, 0)
  return pixelmatch(exp.data, act.data, undefined, expected.width, height, { threshold: 0.1 })
}

const pages = [
  { locale: 'ar' as const, path: pathAr, waitReveal: false },
  { locale: 'en' as const, path: pathEn, waitReveal: slug === 'classes' },
]

for (const pageDef of pages) {
  for (const width of VIEWPORTS) {
    const baselineFile = path.join(baselineRoot, pageDef.locale, slug, `${width}px.png`)
    const baseline = PNG.sync.read(fs.readFileSync(baselineFile))
    const staticPng = await shot(staticBase, pageDef.path, width, pageDef.waitReveal)
    const reactPng = await shot(reactBase, pageDef.path, width, pageDef.waitReveal)
    const staticVsBaseline = diffPng(baseline, staticPng)
    const reactVsBaseline = diffPng(baseline, reactPng)
    const staticVsReact = diffPng(staticPng, reactPng)
  const stale =
      staticVsBaseline > 250 &&
      staticVsReact <= 250 &&
      Math.abs(staticVsBaseline - reactVsBaseline) <= 250
    console.log(
      `${slug}\t${pageDef.locale}\t${width}\tstatic↔base=${staticVsBaseline}\treact↔base=${reactVsBaseline}\tstatic↔react=${staticVsReact}\tstale=${stale}`,
    )
  }
}