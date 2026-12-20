/**
 * Captures React privacy screenshots + pixel diff heatmaps vs Phase 0 baselines.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const baselineRoot = path.resolve(backendRoot, '../docs/nextjs-migration/phase0/screenshots')
const outRoot = path.resolve(backendRoot, '../docs/nextjs-migration/react-prototype/diagnostics')

const VIEWPORTS = [375, 768, 1280, 1440] as const

function heightForWidth(width: number): number {
  if (width <= 375) return 812
  if (width <= 768) return 1024
  return 900
}

function loadPng(filePath: string): PNG {
  return PNG.sync.read(fs.readFileSync(filePath))
}

const pages = [
  { locale: 'ar', path: '/privacy.html' },
  { locale: 'en', path: '/en/privacy.html' },
] as const

const port = process.env.STUDIO_REACT_PORT ?? '3082'
const baseURL = `http://127.0.0.1:${port}`

async function main(): Promise<void> {
  fs.mkdirSync(outRoot, { recursive: true })

  const browser = await chromium.launch()
  const context = await browser.newContext({
    deviceScaleFactor: 1,
  })

  const summary: Array<{
    locale: string
    viewport: number
    diffPixels: number
    baselineW: number
    baselineH: number
    actualW: number
    actualH: number
  }> = []

  for (const pageDef of pages) {
    for (const width of VIEWPORTS) {
      const page = await context.newPage()
      await page.setViewportSize({ width, height: heightForWidth(width) })
      await page.goto(`${baseURL}${pageDef.path}`, { waitUntil: 'load', timeout: 120_000 })
      await page
        .waitForFunction(() => !document.documentElement.classList.contains('is-preloading'), {
          timeout: 5_000,
        })
        .catch(() => undefined)
      await page.waitForTimeout(800)

      const baselineFile = path.join(baselineRoot, pageDef.locale, 'privacy', `${width}px.png`)
      const expected = loadPng(baselineFile)
      const actualBuf = await page.screenshot({ fullPage: true, animations: 'disabled' })
      const actual = PNG.sync.read(actualBuf)

      const height = Math.min(expected.height, actual.height)
      const diff = new PNG({ width: expected.width, height })

      const diffPixels = pixelmatch(expected.data, actual.data, diff.data, expected.width, height, {
        threshold: 0.1,
      })

      const dir = path.join(outRoot, pageDef.locale, `${width}px`)
      fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(path.join(dir, 'actual.png'), PNG.sync.write(actual))
      fs.copyFileSync(baselineFile, path.join(dir, 'baseline.png'))
      fs.writeFileSync(path.join(dir, 'diff.png'), PNG.sync.write(diff))

      summary.push({
        locale: pageDef.locale,
        viewport: width,
        diffPixels,
        baselineW: expected.width,
        baselineH: expected.height,
        actualW: actual.width,
        actualH: actual.height,
      })
      await page.close()
    }
  }

  await browser.close()
  fs.writeFileSync(path.join(outRoot, 'summary.json'), JSON.stringify(summary, null, 2))
  console.log(JSON.stringify(summary, null, 2))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})