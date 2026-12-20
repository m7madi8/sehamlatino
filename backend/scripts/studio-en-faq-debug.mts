import { chromium } from '@playwright/test'

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
await page.goto('http://127.0.0.1:3012/en/faq.html', { waitUntil: 'networkidle', timeout: 60_000 })
await page.waitForTimeout(2000)
const state = await page.evaluate(() => ({
  jsMotion: document.documentElement.classList.contains('js-motion'),
  lines: [...document.querySelectorAll('.reveal-line')].map((el) => ({
    visible: el.classList.contains('is-visible'),
    opacity: getComputedStyle(el).opacity,
  })),
  studio: [...document.scripts].map((s) => s.src).filter(Boolean),
}))
console.log(JSON.stringify(state, null, 2))
await browser.close()