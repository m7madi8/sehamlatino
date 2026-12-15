/**
 * Scans seham-studio HTML and emits asset + route documentation (no HTML/CSS edits).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { BASELINE_PAGES, type BaselinePage } from './baseline-pages'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const studioRoot = path.resolve(__dirname, '../../../seham-studio')
const outDir = __dirname

const CSS_LINK = /<link[^>]+rel=["']stylesheet["'][^>]*>/gi
const SCRIPT_TAG = /<script[^>]+src=["']([^"']+)["'][^>]*>/gi
const HREF_CSS = /href=["']([^"']+\.css[^"']*)["']/i
const META_ROBOTS = /<meta[^>]+name=["']robots["'][^>]+content=["']([^"']+)["']/i
const CANONICAL = /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i

function readHtml(relativeFile: string): string {
  return fs.readFileSync(path.join(studioRoot, relativeFile), 'utf8')
}

function normalizeAsset(href: string, sourceFile: string): string {
  const baseDir = path.dirname(sourceFile).replace(/\\/g, '/')
  let raw = href.split('?')[0]
  if (raw.startsWith('http') || raw.startsWith('//')) return raw
  if (raw.startsWith('/')) return raw.slice(1)
  if (raw.startsWith('../')) {
    return path.normalize(path.join(baseDir, raw)).replace(/\\/g, '/')
  }
  return path.normalize(path.join(baseDir, raw)).replace(/\\/g, '/')
}

function extractStylesheets(html: string, sourceFile: string): string[] {
  const out = new Set<string>()
  for (const tag of html.match(CSS_LINK) ?? []) {
    const m = tag.match(HREF_CSS)
    if (m) out.add(normalizeAsset(m[1], sourceFile))
  }
  return [...out].sort()
}

function extractScripts(html: string, sourceFile: string): string[] {
  const out = new Set<string>()
  let m: RegExpExecArray | null
  const re = new RegExp(SCRIPT_TAG.source, 'gi')
  while ((m = re.exec(html))) {
    out.add(normalizeAsset(m[1], sourceFile))
  }
  const inlineAcademy = /urls\s*=\s*\[([^\]]+)\]/s.exec(html)
  if (inlineAcademy) {
    for (const part of inlineAcademy[1].match(/"([^"]+)"/g) ?? []) {
      out.add(normalizeAsset(part.replace(/"/g, ''), sourceFile))
    }
  }
  return [...out].sort()
}

function nextJsRoute(page: BaselinePage): string {
  if (page.path === '/') return '/(studio)/page'
  if (page.path === '/en/') return '/(studio)/en/page'
  const withoutLeading = page.path.replace(/^\//, '')
  if (page.locale === 'en') {
    const enFile = withoutLeading.replace(/^en\//, '')
    if (enFile === 'index.html') return '/(studio)/en/page'
    return `/(studio)/en/${enFile.replace(/\.html$/, '')}/page`
  }
  if (withoutLeading === 'index.html') return '/(studio)/page'
  return `/(studio)/${withoutLeading.replace(/\.html$/, '')}/page`
}

const pageAssets: Array<{
  slug: string
  locale: string
  sourceFile: string
  path: string
  stylesheets: string[]
  scripts: string[]
  robots: string | null
  canonical: string | null
}> = []

const routeMap: Array<{
  arPath: string | null
  enPath: string | null
  slug: string
  nextJsTarget: string
  seoIndex: boolean
  requiresAuth: boolean
  usesApi: boolean
  usesHyp: boolean
  usesBunny: boolean
  sourceFiles: { ar: string; en?: string }
}> = []

const bySlug = new Map<string, { ar?: BaselinePage; en?: BaselinePage }>()
for (const p of BASELINE_PAGES) {
  const entry = bySlug.get(p.slug) ?? {}
  if (p.locale === 'ar') entry.ar = p
  else entry.en = p
  bySlug.set(p.slug, entry)

  const html = readHtml(p.sourceFile)
  pageAssets.push({
    slug: p.slug,
    locale: p.locale,
    sourceFile: p.sourceFile,
    path: p.path,
    stylesheets: extractStylesheets(html, p.sourceFile),
    scripts: extractScripts(html, p.sourceFile),
    robots: (html.match(META_ROBOTS) ?? [])[1] ?? null,
    canonical: (html.match(CANONICAL) ?? [])[1] ?? null,
  })
}

for (const [slug, pair] of bySlug) {
  if (!pair.ar) continue
  routeMap.push({
    slug,
    arPath: pair.ar.path,
    enPath: pair.en?.path ?? null,
    nextJsTarget: nextJsRoute(pair.ar),
    seoIndex: pair.ar.seoIndex,
    requiresAuth: pair.ar.requiresAuth,
    usesApi: pair.ar.usesApi,
    usesHyp: pair.ar.usesHyp,
    usesBunny: pair.ar.usesBunny,
    sourceFiles: {
      ar: pair.ar.sourceFile,
      en: pair.en?.sourceFile,
    },
  })
}

const sharedChrome = {
  header: {
    description: 'Inline site header + dialog#sl-menu (sl-menu.css, wired in studio.js)',
    css: ['css/studio.css', 'css/sl-menu.css'],
    js: ['js/studio.js', 'js/preloader.js', 'js/seham-numerals.js'],
  },
  footer: {
    description: 'Signature footer block + footer-signature.css on marketing pages',
    css: ['css/footer-signature.css'],
  },
  academyShell: {
    description: 'Catalog, auth gate, checkout, library, lesson player integrations',
    css: ['css/academy-integration.css', 'css/auth-gate.css', 'css/library.css'],
    js: [
      'js/academy-api.js',
      'js/academy-messages.js',
      'js/academy-integration.js',
      'js/academy-player.js',
      'js/academy-gift-redeem.js',
      'js/hyp-checkout.js',
    ],
  },
  motion: {
    description: 'Lenis (desktop wheel), optional GSAP stack via ?motion= / ?perf= profiles',
    css: ['css/seham-motion.css', 'css/preloader.css'],
    js: ['js/seham-motion.js', 'js/seham-perf-diag.js', 'vendor/lenis.min.js', 'vendor/gsap.min.js'],
  },
}

const breakpoints = [
  { note: 'Primary layout bands in studio.css' },
  { max: '520px' },
  { max: '480px' },
  { max: '780px' },
  { max: '900px' },
  { max: '1099.98px' },
  { max: '1100px' },
  { max: '1180px', min: '821px' },
  { min: '761px' },
  { min: '1100px', max: '1439.98px' },
  { min: '1200px' },
  { min: '1367px' },
  { min: '1440px' },
  { min: '1920px' },
  { note: 'Phase 0 screenshot widths: 375, 768, 1280, 1440' },
]

const fonts = [
  { family: 'Alegre Script Pro', file: 'css/fonts/alegre-script-pro.woff2' },
  { family: 'Afeesh', file: 'css/fonts/afeesh.ttf' },
  { note: 'Additional UI fonts loaded via <link> in studio.js (see js/studio.js inject)' },
]

fs.writeFileSync(path.join(outDir, 'PAGE_ASSET_MAP.json'), JSON.stringify(pageAssets, null, 2))
fs.writeFileSync(path.join(outDir, 'URL_ROUTE_MAP.json'), JSON.stringify(routeMap, null, 2))
fs.writeFileSync(
  path.join(outDir, 'DESIGN_INVENTORY.json'),
  JSON.stringify({ sharedChrome, breakpoints, fonts, cssBundleCount: 22, jsBundleCount: 17 }, null, 2),
)

console.log(`Wrote PAGE_ASSET_MAP.json (${pageAssets.length} entries)`)
console.log(`Wrote URL_ROUTE_MAP.json (${routeMap.length} routes)`)
console.log('Wrote DESIGN_INVENTORY.json')