import { chromium } from 'playwright'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'

const staticBase = process.env.PHASE0_STATIC_URL ?? 'http://127.0.0.1:3333'
const reactBase = process.env.REACT_URL ?? 'http://127.0.0.1:3080'
const urlPath = process.argv[2] ?? '/about.html'
const width = Number(process.argv[3] ?? 1280)
const region = process.argv[4] ?? 'main'

async function shot(base: string) {
  const browser = await chromium.launch()
  const page = await browser.newPage({ deviceScaleFactor: 1 })
  const h = width <= 375 ? 812 : width <= 768 ? 1024 : 900
  await page.setViewportSize({ width, height: h })
  await page.goto(`${base}${urlPath}`, { waitUntil: 'load', timeout: 60_000 })
  await page
    .waitForFunction(() => !document.documentElement.classList.contains('is-preloading'), {
      timeout: 5_000,
    })
    .catch(() => undefined)
  await page.evaluate(() => document.fonts.ready).catch(() => undefined)
  await page.waitForTimeout(1_200)
  const locator =
    region === 'main'
      ? page.locator('main')
      : region === 'footer'
        ? page.locator('footer.sl-footer')
        : region === 'header'
          ? page.locator('header.site-header')
          : region === 'body'
            ? page.locator('body')
            : page.locator(region)
  const buf = await locator.screenshot({ animations: 'disabled' })
  await browser.close()
  return PNG.sync.read(buf)
}

const a = await shot(staticBase)
const b = await shot(reactBase)
const height = Math.min(a.height, b.height)
const w = Math.min(a.width, b.width)
const exp = new PNG({ width: w, height })
const act = new PNG({ width: w, height })
PNG.bitblt(a, exp, 0, 0, w, height, 0, 0)
PNG.bitblt(b, act, 0, 0, w, height, 0, 0)
const diff = pixelmatch(exp.data, act.data, undefined, w, height, { threshold: 0.1 })
console.log(urlPath, width, region, 'staticWH', `${a.width}x${a.height}`, 'reactWH', `${b.width}x${b.height}`, 'diff', diff)