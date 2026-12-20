import { chromium } from 'playwright'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'

const urlPath = process.argv[2] ?? '/about.html'
const width = Number(process.argv[3] ?? 1280)
const staticBase = process.env.PHASE0_STATIC_URL ?? 'http://127.0.0.1:3333'
const reactBase = process.env.REACT_URL ?? 'http://127.0.0.1:3080'

async function capture(base: string): Promise<PNG> {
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
  await page.waitForTimeout(900)
  const buf = await page.screenshot({ fullPage: true, animations: 'disabled' })
  await browser.close()
  return PNG.sync.read(buf)
}

const a = await capture(staticBase)
const b = await capture(reactBase)
const height = Math.min(a.height, b.height)
const w = a.width
const diff = new PNG({ width: w, height })
const total = pixelmatch(a.data, b.data, diff.data, w, height, { threshold: 0.1 })
const bands: Array<{ y0: number; y1: number; count: number }> = []
let y0 = -1
let count = 0
for (let y = 0; y < height; y++) {
  let rowDiff = 0
  for (let x = 0; x < w; x++) {
    const i = (w * y + x) * 4
    if (diff.data[i] || diff.data[i + 1] || diff.data[i + 2]) rowDiff++
  }
  if (rowDiff > 0) {
    if (y0 < 0) y0 = y
    count += rowDiff
  } else if (y0 >= 0) {
    bands.push({ y0, y1: y - 1, count })
    y0 = -1
    count = 0
  }
}
if (y0 >= 0) bands.push({ y0, y1: height - 1, count })
console.log(urlPath, width, 'totalDiff', total, 'height', height)
for (const band of bands.slice(0, 12)) {
  console.log(`  y ${band.y0}-${band.y1} (${band.y1 - band.y0 + 1}px) diffPx=${band.count}`)
}