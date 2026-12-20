import { chromium } from 'playwright'

const staticBase = process.env.PHASE0_STATIC_URL ?? 'http://127.0.0.1:3333'
const reactBase = process.env.REACT_URL ?? 'http://127.0.0.1:3100'
const path = process.argv[2] ?? '/coaching.html'

async function snippet(base: string) {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  await page.goto(`${base}${path}`, { waitUntil: 'load' })
  const data = await page.evaluate(() => ({
    mainLen: document.querySelector('main')?.outerHTML.length ?? 0,
    mainClass: document.querySelector('main')?.className,
    fragmentChild: document.querySelector('.studio-marketing-html-fragment')?.innerHTML.length ?? 0,
    headerText: document.querySelector('.site-header')?.outerHTML.slice(0, 200),
    menuLinks: [...document.querySelectorAll('.sl-menu__nav a')].map((a) => a.getAttribute('href')),
  }))
  await browser.close()
  return data
}

const s = await snippet(staticBase)
const r = await snippet(reactBase)
console.log('STATIC', JSON.stringify(s, null, 2))
console.log('REACT ', JSON.stringify(r, null, 2))
console.log('mainLen equal', s.mainLen === r.mainLen)