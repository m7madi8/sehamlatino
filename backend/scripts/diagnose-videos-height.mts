import { chromium } from 'playwright'
import { PNG } from 'pngjs'

const staticBase = process.env.PHASE0_STATIC_URL ?? 'http://127.0.0.1:3333'
const nextBase = process.env.REACT_URL ?? 'http://127.0.0.1:3095'

async function measure(
  base: string,
  urlPath: string,
  locale: 'ar' | 'en',
): Promise<Record<string, unknown>> {
  const browser = await chromium.launch()
  const page = await browser.newPage({ deviceScaleFactor: 1 })
  await page.setViewportSize({ width: 375, height: 812 })
  const target = `${base}${urlPath}`
  const head = await page.request.get(target)
  const res = await page.goto(target, { waitUntil: 'load', timeout: 60_000 })
  await page
    .waitForFunction(() => !document.documentElement.classList.contains('is-preloading'), {
      timeout: 5_000,
    })
    .catch(() => undefined)
  if (locale === 'en') {
    await page
      .waitForFunction(
        () => document.querySelector('.video-grid.reveal-media')?.classList.contains('is-visible'),
        { timeout: 4_000 },
      )
      .catch(() => undefined)
  }
  await page.waitForTimeout(800)
  const info = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    bodyChildCount: document.body.childElementCount,
    mainH: document.querySelector('main')?.getBoundingClientRect().height,
    imgs: [...document.querySelectorAll('.video-link img')].map((i) => ({
      src: i.getAttribute('src'),
      nw: (i as HTMLImageElement).naturalWidth,
      nh: (i as HTMLImageElement).naturalHeight,
    })),
  }))
  const shot = await page.screenshot({ fullPage: true })
  const png = PNG.sync.read(shot)
  const title = await page.title()
  await browser.close()
  return {
    requestStatus: head.status(),
    gotoStatus: res?.status(),
    finalUrl: page.url(),
    title,
    shotH: png.height,
    ...info,
  }
}

async function main() {
  const paths = process.argv.slice(2)
  const list =
    paths.length > 0
      ? paths.map((p) => [p, p.includes('/en/') ? 'en' : 'ar'] as const)
      : ([
          ['/videos.html', 'ar'],
          ['/en/videos.html', 'en'],
        ] as const)
  for (const [urlPath, locale] of list) {
    const s = await measure(staticBase, urlPath, locale)
    const n = await measure(nextBase, urlPath, locale)
    console.log(urlPath, 'STATIC', JSON.stringify(s))
    console.log(urlPath, 'NEXT  ', JSON.stringify(n))
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})