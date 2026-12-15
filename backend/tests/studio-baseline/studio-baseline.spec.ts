import { test } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { BASELINE_PAGES, VIEWPORT_WIDTHS } from '../../../docs/nextjs-migration/phase0/baseline-pages'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const phase0Dir = path.resolve(__dirname, '../../../docs/nextjs-migration/phase0')
const screenshotRoot = path.join(phase0Dir, 'screenshots')
const failuresPath = path.join(phase0Dir, 'screenshot-failures.json')

type FailureRecord = {
  locale: string
  slug: string
  path: string
  viewport: number
  reason: string
}

const failures: FailureRecord[] = []

function heightForWidth(width: number): number {
  if (width <= 375) return 812
  if (width <= 768) return 1024
  return 900
}

for (const pageDef of BASELINE_PAGES) {
  for (const width of VIEWPORT_WIDTHS) {
    test(`${pageDef.locale}/${pageDef.slug} @ ${width}px`, async ({ page }) => {
      const outDir = path.join(screenshotRoot, pageDef.locale, pageDef.slug)
      const outFile = path.join(outDir, `${width}px.png`)
      fs.mkdirSync(outDir, { recursive: true })

      try {
        await page.setViewportSize({ width, height: heightForWidth(width) })
        const response = await page.goto(pageDef.path, {
          waitUntil: 'load',
          timeout: 90_000,
        })

        if (!response) {
          throw new Error('No response from navigation')
        }
        if (response.status() >= 500) {
          throw new Error(`HTTP ${response.status()}`)
        }

        await page
          .waitForFunction(
            () => !document.documentElement.classList.contains('is-preloading'),
            { timeout: 5_000 },
          )
          .catch(() => undefined)
        await page.waitForTimeout(800)

        await page.screenshot({
          path: outFile,
          fullPage: true,
          animations: 'disabled',
        })
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error)
        failures.push({
          locale: pageDef.locale,
          slug: pageDef.slug,
          path: pageDef.path,
          viewport: width,
          reason,
        })
        test.info().annotations.push({ type: 'baseline-miss', description: reason })
        throw error
      }
    })
  }
}

test.afterAll(() => {
  fs.writeFileSync(
    failuresPath,
    JSON.stringify(
      {
        capturedAt: new Date().toISOString(),
        failureCount: failures.length,
        failures,
      },
      null,
      2,
    ),
  )
})