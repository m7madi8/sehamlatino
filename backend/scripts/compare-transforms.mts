import { chromium } from 'playwright'

const staticBase = process.env.PHASE0_STATIC_URL ?? 'http://127.0.0.1:3333'
const reactBase = process.env.REACT_URL ?? 'http://127.0.0.1:3080'
const width = Number(process.argv[2] ?? 1280)

async function read(base: string) {
  const browser = await chromium.launch()
  const page = await browser.newPage({ deviceScaleFactor: 1 })
  await page.setViewportSize({ width, height: 900 })
  await page.goto(`${base}/about.html`, { waitUntil: 'load' })
  await page.waitForTimeout(900)
  const out = await page.evaluate(
    `(() => {
      const tr = (s) => {
        const el = document.querySelector(s);
        if (!el) return null;
        return getComputedStyle(el).transform;
      };
      return {
        heroArt: tr('.hero-art'),
        heroImg: tr('.hero-art img'),
        readProgressW: getComputedStyle(document.querySelector('.read-progress')||document.body).width,
        htmlClass: document.documentElement.className,
      };
    })()`,
  )
  await browser.close()
  return out
}

console.log('STATIC', await read(staticBase))
console.log('REACT ', await read(reactBase))