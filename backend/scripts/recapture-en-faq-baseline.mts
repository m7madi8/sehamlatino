import { chromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

const widths = [375, 768, 1280, 1440] as const
const outDir = path.resolve('../docs/nextjs-migration/phase0/screenshots/en/faq')
const base = process.env.PHASE0_STATIC_URL ?? 'http://127.0.0.1:3333'

const browser = await chromium.launch({ channel: 'chrome' })
for (const w of widths) {
  const page = await browser.newPage()
  const h = w <= 375 ? 812 : w <= 768 ? 1024 : 900
  await page.setViewportSize({ width: w, height: h })
  await page.goto(`${base}/en/faq.html`, { waitUntil: 'load' })
  await page
    .waitForFunction(
      () => {
        const lines = [...document.querySelectorAll('.reveal-line')]
        if (lines.length === 0) return true
        return lines.every((el) => el.classList.contains('is-visible'))
      },
      { timeout: 10_000 },
    )
    .catch(() => undefined)
  await page.evaluate(() => document.fonts?.ready)
  await page.waitForTimeout(300)
  const out = path.join(outDir, `${w}px.png`)
  fs.mkdirSync(outDir, { recursive: true })
  await page.screenshot({ path: out, fullPage: true, animations: 'disabled' })
  console.log('wrote', out)
  await page.close()
}
await browser.close()