import { chromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { PNG } from 'pngjs'

const baseline = PNG.sync.read(
  fs.readFileSync(
    path.resolve('../docs/nextjs-migration/phase0/screenshots/en/faq/375px.png'),
  ),
)

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
await page.setViewportSize({ width: 375, height: 812 })
await page.goto('http://127.0.0.1:3012/en/faq.html', { waitUntil: 'load' })
await page.waitForTimeout(2000)
const actual = PNG.sync.read(await page.screenshot({ fullPage: true, animations: 'disabled' }))
console.log('baseline', baseline.width, baseline.height, 'actual', actual.width, actual.height)
await browser.close()