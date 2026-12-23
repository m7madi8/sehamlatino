/**
 * Scroll rAF baseline: compare reference static vs Next production home.
 * Usage:
 *   REF_URL=http://127.0.0.1:4617 NEXT_URL=http://127.0.0.1:3070 npx tsx scripts/perf-scroll-baseline.mts
 *   (Next should be `next start` production, not dev.)
 */
import { chromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const refUrl = process.env.REF_URL ?? 'http://127.0.0.1:4617/'
const nextUrl = process.env.NEXT_URL ?? 'http://localhost:3000/'
const cpuRate = Number(process.env.CPU_THROTTLE ?? '1')

const SCROLL_EVAL = `
(async () => {
  await new Promise((r) => {
    if (!document.documentElement.classList.contains('is-preloading')) return r()
    document.addEventListener('seham:preload-done', r, { once: true })
    setTimeout(r, 9000)
  })
  await new Promise((r) => setTimeout(r, 1500))
  const runtime = {
    lenis: !!window.__sehamLenis,
    reactLenis: !!window.__sehamReactLenis,
    gsap: !!window.gsap,
    stCount: window.ScrollTrigger?.getAll?.().length ?? 0,
  }
  const frames = []
  let running = true
  let last = performance.now()
  const loop = (t) => {
    if (!running) return
    frames.push(t - last)
    last = t
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
  const startY = scrollY
  for (let i = 0; i < 35; i++) {
    window.scrollBy({ top: 500, left: 0, behavior: 'instant' })
    await new Promise((r) => setTimeout(r, 70))
  }
  await new Promise((r) => setTimeout(r, 600))
  running = false
  const avg = frames.reduce((s, x) => s + x, 0) / Math.max(1, frames.length)
  const sorted = [...frames].sort((a, b) => a - b)
  const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? 0
  return {
    runtime,
    scrollDelta: scrollY - startY,
    frameSamples: frames.length,
    fpsApprox: 1000 / avg,
    frameAvgMs: avg,
    frameP95Ms: p95,
    framesOver32ms: frames.filter((f) => f > 32).length,
    framesOver50ms: frames.filter((f) => f > 50).length,
  }
})()
`

type ScrollSample = {
  url: string
  cpuRate: number
  scroll: Awaited<ReturnType<typeof measure>>
}

async function measure(url: string): Promise<ScrollSample['scroll']> {
  const browser = await chromium.launch({ headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  const client = await context.newCDPSession(page)
  if (cpuRate > 1) {
    await client.send('Emulation.setCPUThrottlingRate', { rate: cpuRate })
  }
  await page.goto(url, { waitUntil: 'networkidle', timeout: 120_000 })
  const scroll = await page.evaluate(SCROLL_EVAL)
  await browser.close()
  return scroll as ScrollSample['scroll']
}

async function main() {
  const outDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../docs/perf-baselines')
  fs.mkdirSync(outDir, { recursive: true })

  const rows: ScrollSample[] = []
  for (const [label, url] of [
    ['ref', refUrl],
    ['next', nextUrl],
  ] as const) {
    try {
      const scroll = await measure(url)
      rows.push({ url: `${label}:${url}`, cpuRate, scroll })
      console.log(label, JSON.stringify(scroll.runtime), 'fps', scroll.fpsApprox?.toFixed(1))
    } catch (e) {
      console.error(label, 'failed', e)
      rows.push({
        url: `${label}:${url}`,
        cpuRate,
        scroll: {
          error: String(e),
        } as ScrollSample['scroll'],
      })
    }
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const outFile = path.join(outDir, `scroll-raf-${stamp}.json`)
  fs.writeFileSync(
    outFile,
    JSON.stringify({ collectedAt: new Date().toISOString(), cpuRate, samples: rows }, null, 2),
  )
  console.log('wrote', outFile)
}

main()