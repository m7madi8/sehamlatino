/**
 * Scroll performance diagnosis (production `next start` only).
 * Usage: NEXT_URL=http://127.0.0.1:3070 npx tsx scripts/perf-scroll-diagnose.mts
 */
import { chromium, type Page } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const baseUrl = process.env.NEXT_URL ?? 'http://127.0.0.1:3070/'
const cpuRate = Number(process.env.CPU_THROTTLE ?? '4')

type Case = { name: string; path: string; width: number; height: number; motion?: string }

const CASES: Case[] = [
  { name: 'ar-desktop-native', path: '/', width: 1440, height: 900 },
  { name: 'en-desktop-native', path: '/en', width: 1440, height: 900 },
  { name: 'ar-mobile-native', path: '/', width: 390, height: 844 },
  { name: 'en-mobile-native', path: '/en', width: 390, height: 844 },
  { name: 'ar-desktop-lenis', path: '/?motion=lenis', width: 1440, height: 900, motion: 'lenis' },
]

const SCROLL_DIAG = `
(async () => {
  await new Promise((r) => {
    if (!document.documentElement.classList.contains('is-preloading')) return r()
    document.addEventListener('seham:preload-done', r, { once: true })
    setTimeout(r, 12000)
  })
  await new Promise((r) => setTimeout(r, 2000))

  const html = document.documentElement
  const scrollBehavior = getComputedStyle(html).scrollBehavior
  const bodyScrollBehavior = getComputedStyle(document.body).scrollBehavior

  let lenisRafCalls = 0
  const lenis = window.__sehamLenis
  if (lenis && typeof lenis.raf === 'function') {
    const orig = lenis.raf.bind(lenis)
    lenis.raf = function (t) {
      lenisRafCalls++
      return orig(t)
    }
  }

  const longTasks = []
  let obs
  try {
    obs = new PerformanceObserver((list) => {
      for (const e of list.getEntries()) longTasks.push({ start: e.startTime, duration: e.duration, name: e.name })
    })
    obs.observe({ type: 'longtask', buffered: true })
  } catch (_) {}

  const frames = []
  let running = true
  let last = performance.now()
  const rafLoop = (t) => {
    if (!running) return
    frames.push(t - last)
    last = t
    requestAnimationFrame(rafLoop)
  }
  requestAnimationFrame(rafLoop)

  const startY = scrollY
  for (let i = 0; i < 40; i++) {
  window.scrollBy({ top: 420, left: 0, behavior: 'instant' })
    await new Promise((r) => setTimeout(r, 55))
  }
  await new Promise((r) => setTimeout(r, 800))
  running = false
  obs?.disconnect?.()

  const stAll = window.ScrollTrigger?.getAll?.() ?? []
  const scrubCount = stAll.filter((st) => st.vars && st.vars.scrub).length

  const header = document.querySelector('.site-header')
  const headerCS = header ? getComputedStyle(header) : null

  const transitionsOnReveal = []
  document.querySelectorAll('[data-seham-reveal], .is-seham-reveal-armed').forEach((el) => {
    const tr = getComputedStyle(el).transition
    if (tr && tr !== 'all 0s ease 0s' && !tr.startsWith('none')) transitionsOnReveal.push(tr.slice(0, 80))
  })

  const avg = frames.reduce((s, x) => s + x, 0) / Math.max(1, frames.length)
  const sorted = [...frames].sort((a, b) => a - b)

  return {
    scrollBehavior: { html: scrollBehavior, body: bodyScrollBehavior },
    runtime: {
      lenis: !!lenis,
      reactLenis: !!window.__sehamReactLenis,
      lenisAutoRaf: lenis?.options?.autoRaf ?? null,
      lenisLerp: lenis?.options?.lerp ?? null,
      lenisRafCallsDuringScroll: lenisRafCalls,
      gsap: !!window.gsap,
      stCount: stAll.length,
      scrubScrollTriggers: scrubCount,
      motionNative: html.classList.contains('motion-native'),
    },
    scrollDelta: scrollY - startY,
    frameAvgMs: avg,
    frameP95Ms: sorted[Math.floor(sorted.length * 0.95)] ?? 0,
    framesOver32ms: frames.filter((f) => f > 32).length,
    framesOver50ms: frames.filter((f) => f > 50).length,
    longTasksDuringScroll: longTasks.filter((t) => t.duration >= 50).length,
    longTaskTopMs: longTasks.sort((a, b) => b.duration - a.duration).slice(0, 5).map((t) => Math.round(t.duration)),
    header: headerCS
      ? {
          backdropFilter: headerCS.backdropFilter,
          transition: headerCS.transition.slice(0, 120),
          willChange: headerCS.willChange,
        }
      : null,
    revealCssTransitions: transitionsOnReveal.slice(0, 5),
    sectionReveal: {
      pending: html.classList.contains('js-seham-reveal-pending'),
      ready: html.classList.contains('js-seham-reveal-ready'),
    },
  }
})()
`

async function traceScroll(page: Page, label: string) {
  const client = await page.context().newCDPSession(page)
  await client.send('Performance.enable')
  await client.send('Tracing.start', {
    categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline'],
    options: 'sampling-frequency=10000',
  })
  const diag = await page.evaluate(SCROLL_DIAG)
  const trace = await client.send('Tracing.end')
  await client.send('Performance.disable')

  const outDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../docs/perf-baselines')
  fs.mkdirSync(outDir, { recursive: true })
  const tracePath = path.join(outDir, `trace-${label}-${Date.now()}.json`)
  if (trace.stream) fs.writeFileSync(tracePath, JSON.stringify(trace))

  return { diag, tracePath }
}

async function runCase(c: Case) {
  const browser = await chromium.launch({ headless: true })
  const context = await browser.newContext({
    viewport: { width: c.width, height: c.height },
    deviceScaleFactor: c.width < 500 ? 2 : 1,
  })
  const page = await context.newPage()
  const client = await context.newCDPSession(page)
  if (cpuRate > 1) {
    await client.send('Emulation.setCPUThrottlingRate', { rate: cpuRate })
  }
  const url = new URL(c.path, baseUrl).href
  await page.goto(url, { waitUntil: 'networkidle', timeout: 120_000 })
  const { diag, tracePath } = await traceScroll(page, c.name)
  await browser.close()
  return { case: c.name, url, cpuRate, ...diag, tracePath }
}

async function main() {
  const results = []
  for (const c of CASES) {
    console.log('measuring', c.name)
    results.push(await runCase(c))
  }
  const outDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../docs/perf-baselines')
  const outFile = path.join(outDir, `scroll-diagnose-${Date.now()}.json`)
  fs.writeFileSync(outFile, JSON.stringify({ baseUrl, cpuRate, results }, null, 2))
  console.log('wrote', outFile)
  for (const r of results) {
    console.log(
      r.case,
      'fps~',
      (1000 / (r.frameAvgMs as number)).toFixed(1),
      'p95',
      (r.frameP95Ms as number).toFixed(1),
      'ms',
      '>32ms',
      r.framesOver32ms,
      'longTasks50+',
      r.longTasksDuringScroll,
      'ST',
      (r.runtime as { stCount: number }).stCount,
    )
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})