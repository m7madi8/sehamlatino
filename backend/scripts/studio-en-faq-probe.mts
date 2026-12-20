import { chromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'

const baseline = PNG.sync.read(
  fs.readFileSync(
    path.resolve('../docs/nextjs-migration/phase0/screenshots/en/faq/375px.png'),
  ),
)

async function diff(url: string) {
  const browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage()
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto(url, { waitUntil: 'load' })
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
  await page.waitForTimeout(1200)
  const actual = PNG.sync.read(await page.screenshot({ fullPage: true, animations: 'disabled' }))
  const diff = new PNG({ width: baseline.width, height: baseline.height })
  const n = pixelmatch(baseline.data, actual.data, diff.data, baseline.width, baseline.height, {
    threshold: 0.1,
  })
  if (url.includes('3012')) {
    fs.writeFileSync('en-faq-actual-375.png', PNG.sync.write(actual))
    fs.writeFileSync('en-faq-diff-375.png', PNG.sync.write(diff))
  }
  await browser.close()
  return n
}

async function diffAgainstBaseline(url: string) {
  const browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage()
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto(url, { waitUntil: 'load' })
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
  await page.waitForTimeout(1200)
  const actual = PNG.sync.read(await page.screenshot({ fullPage: true, animations: 'disabled' }))
  const n = pixelmatch(baseline.data, actual.data, null, baseline.width, baseline.height, {
    threshold: 0.1,
  })
  await browser.close()
  return n
}

console.log('baseline vs next', await diffAgainstBaseline('http://127.0.0.1:3012/en/faq.html'))