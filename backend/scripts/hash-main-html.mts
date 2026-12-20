import crypto from 'node:crypto'
import { chromium } from 'playwright'

const path = process.argv[2] ?? '/about.html'
const staticBase = process.env.PHASE0_STATIC_URL ?? 'http://127.0.0.1:3333'
const reactBase = process.env.REACT_URL ?? 'http://127.0.0.1:3080'

async function digest(base: string) {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  await page.goto(`${base}${path}`, { waitUntil: 'load' })
  const main = await page.locator('main').innerHTML()
  const footer = await page.locator('footer.sl-footer').innerHTML().catch(() => '')
  const header = await page.locator('header.site-header').innerHTML().catch(() => '')
  const dialog = await page.locator('#sl-menu').innerHTML().catch(() => '')
  const docHtml = await page.content()
  const headLinks = await page.evaluate(() =>
    [...document.querySelectorAll('head link[rel="stylesheet"]')].map((l) => l.getAttribute('href')),
  )
  await browser.close()
  return {
    mainSha: crypto.createHash('sha256').update(main).digest('hex'),
    mainLen: main.length,
    footerSha: crypto.createHash('sha256').update(footer).digest('hex'),
    footerLen: footer.length,
    headerSha: crypto.createHash('sha256').update(header).digest('hex'),
    dialogLen: dialog.length,
    docSha: crypto.createHash('sha256').update(docHtml).digest('hex'),
    docLen: docHtml.length,
    headLinks,
  }
}

const s = await digest(staticBase)
const r = await digest(reactBase)
console.log('STATIC', s)
console.log('REACT ', r)
console.log('mainSha equal', s.mainSha === r.mainSha)
console.log('footerSha equal', s.footerSha === r.footerSha)
console.log('headerSha equal', s.headerSha === r.headerSha)