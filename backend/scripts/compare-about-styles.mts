import { chromium } from 'playwright'

const width = Number(process.argv[2] ?? 1280)
const staticBase = process.env.PHASE0_STATIC_URL ?? 'http://127.0.0.1:3333'
const reactBase = process.env.REACT_URL ?? 'http://127.0.0.1:3080'

async function sample(base: string) {
  const browser = await chromium.launch()
  const page = await browser.newPage({ deviceScaleFactor: 1 })
  await page.setViewportSize({ width, height: 900 })
  await page.goto(`${base}/about.html`, { waitUntil: 'load', timeout: 60_000 })
  await page
    .waitForFunction(() => !document.documentElement.classList.contains('is-preloading'), {
      timeout: 5_000,
    })
    .catch(() => undefined)
  await page.waitForTimeout(900)
  const data = await page.evaluate(
    `(() => {
      const hero = document.querySelector('.hero');
      const pick = (el) => {
        if (!el) return null;
        const st = getComputedStyle(el);
        return { display: st.display, gridTemplateColumns: st.gridTemplateColumns, height: st.height };
      };
      let editorialLoaded = false;
      for (const ss of document.styleSheets) {
        if (String(ss.href || '').includes('my-story-editorial')) editorialLoaded = true;
      }
      return {
        hero: pick(hero),
        heroArt: pick(document.querySelector('.hero-art')),
        beginnings: pick(document.querySelector('.beginnings')),
        vision: pick(document.querySelector('#vision')),
        stylesheetCount: document.styleSheets.length,
        editorialLoaded,
      };
    })()`,
  )
  await browser.close()
  return data
}

const s = await sample(staticBase)
const r = await sample(reactBase)
console.log('STATIC', JSON.stringify(s, null, 2))
console.log('REACT ', JSON.stringify(r, null, 2))