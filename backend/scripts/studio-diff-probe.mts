import { chromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'

const baseline = PNG.sync.read(
  fs.readFileSync(
    path.resolve('../docs/nextjs-migration/phase0/screenshots/ar/privacy/1280px.png'),
  ),
)

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
await page.setViewportSize({ width: 1280, height: 900 })
const port = process.env.STUDIO_VISUAL_PORT ?? '3012'
await page.goto(`http://127.0.0.1:${port}/privacy.html`, { waitUntil: 'load' })
await page.waitForTimeout(2500)
const actual = PNG.sync.read(await page.screenshot({ fullPage: true, animations: 'disabled' }))
const diff = new PNG({ width: baseline.width, height: baseline.height })
const n = pixelmatch(baseline.data, actual.data, diff.data, baseline.width, baseline.height, {
  threshold: 0.1,
})
fs.writeFileSync('probe-diff.png', PNG.sync.write(diff))
console.log('diff pixels', n, 'size', baseline.width, baseline.height)
await browser.close()