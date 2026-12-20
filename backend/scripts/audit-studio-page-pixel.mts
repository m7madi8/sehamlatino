/**
 * Compare Phase 0 baseline PNGs vs static host vs Next React route (pixel diff).
 * Usage: npx tsx scripts/audit-studio-page-pixel.mts --slug accessibility --path-ar /accessibility.html --path-en /en/accessibility.html
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const baselineRoot = path.resolve(backendRoot, '../docs/nextjs-migration/phase0/screenshots')

const VIEWPORTS = [375, 768, 1280, 1440] as const
const staticBase = process.env.PHASE0_STATIC_URL ?? 'http://127.0.0.1:3333'
const reactBase = process.env.REACT_URL ?? 'http://127.0.0.1:3082'

const slug = process.argv.find((a) => a.startsWith('--slug='))?.split('=')[1] ?? 'accessibility'
const pathAr = process.argv.find((a) => a.startsWith('--path-ar='))?.split('=')[1] ?? '/accessibility.html'
const pathEn = process.argv.find((a) => a.startsWith('--path-en='))?.split('=')[1] ?? '/en/accessibility.html'

function heightForWidth(width: number): number {
  if (width <= 375) return 812
  if (width <= 768) return 1024
  return 900
}

async function captureDiff(
  baseURL: string,
  locale: 'ar' | 'en',
  width: number,
  urlPath: string,
): Promise<number> {
  const browser = await chromium.launch()
  const page = await browser.newPage({ deviceScaleFactor: 1 })
  await page.setViewportSize({ width, height: heightForWidth(width) })
  await page.goto(`${baseURL}${urlPath}`, { waitUntil: 'load', timeout: 60_000 })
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

  const expected = PNG.sync.read(
    fs.readFileSync(path.join(baselineRoot, locale, slug, `${width}px.png`)),
  )
  const actual = PNG.sync.read(await page.screenshot({ fullPage: true, animations: 'disabled' }))
  if (expected.width !== actual.width) {
    await browser.close()
    throw new Error(
      `Width mismatch ${locale} ${width}px baseline=${expected.width} actual=${actual.width}`,
    )
  }
  const height = Math.min(expected.height, actual.height)
  const expCrop = new PNG({ width: expected.width, height })
  const actCrop = new PNG({ width: actual.width, height })
  PNG.bitblt(expected, expCrop, 0, 0, expected.width, height, 0, 0)
  PNG.bitblt(actual, actCrop, 0, 0, actual.width, height, 0, 0)
  const diffPixels = pixelmatch(expCrop.data, actCrop.data, undefined, expected.width, height, {
    threshold: 0.1,
  })
  await browser.close()
  return diffPixels
}

async function main(): Promise<void> {
  const pages = [
    { locale: 'ar' as const, path: pathAr },
    { locale: 'en' as const, path: pathEn },
  ]
  for (const pageDef of pages) {
    for (const width of VIEWPORTS) {
      const staticDiff = await captureDiff(staticBase, pageDef.locale, width, pageDef.path)
      const reactDiff = await captureDiff(reactBase, pageDef.locale, width, pageDef.path)
      console.log(
        `${slug}\t${pageDef.locale}\t${width}px\tstatic=${staticDiff}\treact=${reactDiff}\tbaselineStale=${staticDiff > 0 && staticDiff === reactDiff}`,
      )
    }
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})