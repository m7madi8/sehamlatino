import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const baselineRoot = path.resolve(backendRoot, '../docs/nextjs-migration/phase0/screenshots')

const VIEWPORTS = [375, 768, 1280, 1440] as const

function heightForWidth(width: number): number {
  if (width <= 375) return 812
  if (width <= 768) return 1024
  return 900
}

async function audit(baseURL: string, label: string): Promise<void> {
  const browser = await chromium.launch()
  const context = await browser.newContext({ deviceScaleFactor: 1 })

  for (const locale of ['ar', 'en'] as const) {
    const urlPath = locale === 'ar' ? '/privacy.html' : '/en/privacy.html'
    for (const width of VIEWPORTS) {
      const page = await context.newPage()
      await page.setViewportSize({ width, height: heightForWidth(width) })
      await page.goto(`${baseURL}${urlPath}`, { waitUntil: 'load', timeout: 60_000 })
      await page
        .waitForFunction(() => !document.documentElement.classList.contains('is-preloading'), {
          timeout: 5_000,
        })
        .catch(() => undefined)
      await page.waitForTimeout(800)

      const expected = PNG.sync.read(
        fs.readFileSync(path.join(baselineRoot, locale, 'privacy', `${width}px.png`)),
      )
      const actual = PNG.sync.read(await page.screenshot({ fullPage: true, animations: 'disabled' }))
      const height = Math.min(expected.height, actual.height)
      const diffPixels = pixelmatch(expected.data, actual.data, undefined, expected.width, height, {
        threshold: 0.1,
      })
      console.log(
        `${label}\t${locale}\t${width}px\tdiff=${diffPixels}\tbaseline=${expected.width}x${expected.height}\tactual=${actual.width}x${actual.height}`,
      )
      await page.close()
    }
  }

  await browser.close()
}

const staticUrl = process.env.STATIC_URL ?? 'http://127.0.0.1:3333'
const reactUrl = process.env.REACT_URL ?? 'http://127.0.0.1:3082'

await audit(staticUrl, 'phase0-static')
await audit(reactUrl, 'next-react')