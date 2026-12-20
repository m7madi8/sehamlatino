import { chromium } from 'playwright'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'

const staticBase = process.env.PHASE0_STATIC_URL ?? 'http://127.0.0.1:3333'
const reactBase = process.env.REACT_URL ?? 'http://127.0.0.1:3100'
const urlPath = process.argv[2] ?? '/coaching.html'
const width = Number(process.argv[3] ?? 375)

async function blockCoachingApi(page: import('playwright').Page, urlPath: string, base: string) {
  if (urlPath.includes('coaching') && base === reactBase) {
    await page.route('**/api/academy/v1/**', (route) => {
      route.fulfill({ status: 502, contentType: 'application/json', body: '{}' })
    })
  }
}

async function shot(base: string) {
  const browser = await chromium.launch()
  const page = await browser.newPage({ deviceScaleFactor: 1 })
  await blockCoachingApi(page, urlPath, base)
  const h = width <= 375 ? 812 : width <= 768 ? 1024 : 900
  await page.setViewportSize({ width, height: h })
  await page.goto(`${base}${urlPath}`, { waitUntil: 'load', timeout: 60_000 })
  await page
    .waitForFunction(() => !document.documentElement.classList.contains('is-preloading'), {
      timeout: 5_000,
    })
    .catch(() => undefined)
  if (urlPath.includes('/en/classes')) {
    await page
      .waitForFunction(
        () =>
          document.documentElement.classList.contains('js-motion') &&
          document.querySelector('.reveal-media')?.classList.contains('is-visible'),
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
  const buf = await page.screenshot({ fullPage: true, animations: 'disabled' })
  await browser.close()
  return PNG.sync.read(buf)
}

const a = await shot(staticBase)
const b = await shot(reactBase)
const height = Math.min(a.height, b.height)
const exp = new PNG({ width: a.width, height })
const act = new PNG({ width: b.width, height })
PNG.bitblt(a, exp, 0, 0, a.width, height, 0, 0)
PNG.bitblt(b, act, 0, 0, b.width, height, 0, 0)
const diff = pixelmatch(exp.data, act.data, undefined, a.width, height, { threshold: 0.1 })
console.log(urlPath, width, 'staticH', a.height, 'reactH', b.height, 'diff', diff)