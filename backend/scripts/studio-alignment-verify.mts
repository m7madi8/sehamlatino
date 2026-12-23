/**
 * Meaningful parity: marketing body + studio-owned assets vs seham-studio source.
 * Usage: NEXT_BASE=http://localhost:3070 npx tsx scripts/studio-alignment-verify.mts
 *
 * Full-document byte equality is not used (App Router shell + /_next are expected).
 * Asset bytes on disk: npm run studio:sync-verify
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { normalizeStudioAssetUrls } from '../src/studio/normalize-head.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const studio = path.join(root, 'seham-studio')
const nextBase = process.env.NEXT_BASE ?? 'http://localhost:3000'

/** Next-only head assets (injectPublicMotionAssets); not in static seham-studio HTML. */
export const NEXT_ALLOWED_STUDIO_ASSET_EXTRAS = new Set([
  '/css/section-reveal.css',
  '/js/section-reveal.js',
])

const PAGES: Array<{ path: string; file: string }> = [
  { path: '/', file: 'index.html' },
  { path: '/index.html', file: 'index.html' },
  { path: '/about.html', file: 'about.html' },
  { path: '/classes.html', file: 'classes.html' },
  { path: '/coaching.html', file: 'coaching.html' },
  { path: '/contact.html', file: 'contact.html' },
  { path: '/faq.html', file: 'faq.html' },
  { path: '/privacy.html', file: 'privacy.html' },
  { path: '/videos.html', file: 'videos.html' },
  { path: '/gift.html', file: 'gift.html' },
  { path: '/courses.html', file: 'courses.html' },
  { path: '/en/index.html', file: 'en/index.html' },
  { path: '/en/about.html', file: 'en/about.html' },
  { path: '/en/classes.html', file: 'en/classes.html' },
]

function assetPathKey(href: string): string | null {
  if (href.startsWith('/_next/')) return null
  if (!/^\/(css|js|vendor)\//.test(href)) return null
  return href.split('?')[0]
}

function collectStudioScriptSrcs(html: string): string[] {
  const keys = new Set<string>()
  for (const m of html.matchAll(/<script[^>]*src="([^"]+)"/gi)) {
    const key = assetPathKey(m[1])
    if (key) keys.add(key)
  }
  return [...keys].sort()
}

function collectStudioStyleHrefs(html: string): string[] {
  const keys = new Set<string>()
  for (const m of html.matchAll(/<link[^>]*href="([^"]+)"[^>]*rel="stylesheet"/gi)) {
    const key = assetPathKey(m[1])
    if (key) keys.add(key)
  }
  return [...keys].sort()
}

export function extractCanonicalBody(html: string): string {
  const m = html.match(/<body[^>]*>([\s\S]*)<\/body>/i)
  if (!m) throw new Error('canonical HTML missing <body>')
  return m[1].trim()
}

export function extractMarketingFragment(html: string): string {
  const openRe = /<div class="studio-marketing-html-fragment"[^>]*>/i
  const open = html.match(openRe)
  if (!open || open.index === undefined) {
    throw new Error('Next HTML missing .studio-marketing-html-fragment')
  }
  let depth = 1
  let i = open.index + open[0].length
  while (i < html.length && depth > 0) {
    const nextOpen = html.indexOf('<div', i)
    const nextClose = html.indexOf('</div>', i)
    if (nextClose === -1) {
      throw new Error('Unclosed .studio-marketing-html-fragment')
    }
    if (nextOpen !== -1 && nextOpen < nextClose) {
      depth += 1
      i = nextOpen + 4
      continue
    }
    depth -= 1
    if (depth === 0) {
      return html.slice(open.index + open[0].length, nextClose).trim()
    }
    i = nextClose + 6
  }
  throw new Error('Unclosed .studio-marketing-html-fragment')
}

function forbiddenLenisMarkers(html: string): string[] {
  const issues: string[] = []
  if (/data-lenis-react\s*=\s*["']1["']/i.test(html)) {
    issues.push('data-lenis-react="1" on document')
  }
  if (/<script[^>]*src="[^"]*lenis\/react/i.test(html)) {
    issues.push('lenis/react script in markup')
  }
  if (/<script[^>]*src="[^"]*\/_next\/[^"]*lenis/i.test(html)) {
    issues.push('Next chunk referencing Lenis React')
  }
  return issues
}

function compareAssetRefs(
  canonicalHtml: string,
  nextHtml: string,
): { ok: boolean; missingInNext: string[]; unexpectedInNext: string[] } {
  const canonicalScripts = collectStudioScriptSrcs(canonicalHtml)
  const nextScripts = collectStudioScriptSrcs(nextHtml)
  const canonicalStyles = collectStudioStyleHrefs(canonicalHtml)
  const nextStyles = collectStudioStyleHrefs(nextHtml)

  const missingScripts = canonicalScripts.filter((s) => !nextScripts.includes(s))
  const missingStyles = canonicalStyles.filter((s) => !nextStyles.includes(s))
  const extraScripts = nextScripts.filter(
    (s) => !canonicalScripts.includes(s) && !NEXT_ALLOWED_STUDIO_ASSET_EXTRAS.has(s),
  )
  const extraStyles = nextStyles.filter(
    (s) => !canonicalStyles.includes(s) && !NEXT_ALLOWED_STUDIO_ASSET_EXTRAS.has(s),
  )

  return {
    ok:
      missingScripts.length === 0 &&
      missingStyles.length === 0 &&
      extraScripts.length === 0 &&
      extraStyles.length === 0,
    missingInNext: [...missingScripts, ...missingStyles],
    unexpectedInNext: [...extraScripts, ...extraStyles],
  }
}

async function main() {
  const rows: Array<Record<string, unknown>> = []

  for (const page of PAGES) {
    const srcPath = path.join(studio, page.file)
    const raw = fs.readFileSync(srcPath, 'utf8')
    const expected = normalizeStudioAssetUrls(raw)
    let nextHtml = ''
    let fetchOk = false
    try {
      const res = await fetch(`${nextBase}${page.path}`)
      fetchOk = res.ok
      nextHtml = await res.text()
    } catch (e) {
      rows.push({ path: page.path, error: String(e) })
      continue
    }

    const expectedBody = extractCanonicalBody(expected)
    let fragment = ''
    let bodyMatch = false
    let fragmentError: string | undefined
    try {
      fragment = extractMarketingFragment(nextHtml)
      bodyMatch = expectedBody === fragment
    } catch (e) {
      fragmentError = String(e)
    }

    const assets = compareAssetRefs(expected, nextHtml)
    const lenisIssues = forbiddenLenisMarkers(nextHtml)

    const match =
      fetchOk &&
      bodyMatch &&
      assets.ok &&
      lenisIssues.length === 0 &&
      !fragmentError

    rows.push({
      path: page.path,
      file: page.file,
      fetchOk,
      match,
      bodyMatch,
      bodyLenExpected: expectedBody.length,
      bodyLenNext: fragment.length,
      assetsOk: assets.ok,
      missingAssets: assets.missingInNext,
      unexpectedAssets: assets.unexpectedInNext,
      lenisMarkers: lenisIssues,
      fragmentError,
    })
  }

  console.log(JSON.stringify(rows, null, 2))
  const failed = rows.filter((r) => !r.match && !r.error)
  process.exit(failed.length ? 1 : 0)
}

main()