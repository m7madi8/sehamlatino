/**
 * Extracts <body> inner HTML and SEO from studio HTML sources (Phase 1 codegen).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const studioRoot = path.join(root, 'seham-studio')
const outDir = path.join(root, 'backend/src/studio/content')

const PAGES: Array<{ id: string; file: string }> = [
  { id: 'home.ar', file: 'index.html' },
  { id: 'home.en', file: 'en/index.html' },
  { id: 'privacy.ar', file: 'privacy.html' },
  { id: 'privacy.en', file: 'en/privacy.html' },
  { id: 'accessibility.ar', file: 'accessibility.html' },
  { id: 'accessibility.en', file: 'en/accessibility.html' },
  { id: 'faq.ar', file: 'faq.html' },
  { id: 'faq.en', file: 'en/faq.html' },
  { id: 'contact.ar', file: 'contact.html' },
  { id: 'contact.en', file: 'en/contact.html' },
  { id: 'videos.ar', file: 'videos.html' },
  { id: 'videos.en', file: 'en/videos.html' },
  { id: 'self-training.ar', file: 'self-training.html' },
  { id: 'self-training.en', file: 'en/self-training.html' },
  { id: 'about.ar', file: 'about.html' },
  { id: 'about.en', file: 'en/about.html' },
  { id: 'classes.ar', file: 'classes.html' },
  { id: 'classes.en', file: 'en/classes.html' },
  { id: 'coaching.ar', file: 'coaching.html' },
  { id: 'coaching.en', file: 'en/coaching.html' },
  { id: 'courses.ar', file: 'courses.html' },
  { id: 'courses.en', file: 'en/courses.html' },
  { id: 'online-course.ar', file: 'online-course.html' },
  { id: 'online-course.en', file: 'en/online-course.html' },
  { id: 'account.ar', file: 'account.html' },
  { id: 'account.en', file: 'en/account.html' },
  { id: 'register.ar', file: 'register.html' },
  { id: 'register.en', file: 'en/register.html' },
  { id: 'library.ar', file: 'library.html' },
  { id: 'library.en', file: 'en/library.html' },
  { id: 'lesson.ar', file: 'lesson.html' },
  { id: 'lesson.en', file: 'en/lesson.html' },
  { id: 'checkout.ar', file: 'checkout.html' },
  { id: 'checkout.en', file: 'en/checkout.html' },
  { id: 'gift.ar', file: 'gift.html' },
  { id: 'gift.en', file: 'en/gift.html' },
  { id: 'redeem-gift.ar', file: 'redeem-gift.html' },
  { id: 'redeem-gift.en', file: 'en/redeem-gift.html' },
]

function extractBodyClass(html: string): string {
  const m = html.match(/<body[^>]*class=["']([^"']+)["']/i)
  return m?.[1] ?? ''
}

function extractBodyInner(html: string): string {
  const open = html.match(/<body[^>]*>/i)
  if (!open || open.index === undefined) throw new Error('no body')
  const start = open.index + open[0].length
  const close = html.lastIndexOf('</body>')
  if (close < 0) throw new Error('no /body')
  return html.slice(start, close).trim()
}

function extractJsonLd(html: string): string | null {
  const m = html.match(
    /<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/i,
  )
  return m?.[1]?.trim() ?? null
}

function extractBetween(html: string, startMark: string, endMark: string): string {
  const s = html.indexOf(startMark)
  const e = html.indexOf(endMark, s)
  if (s < 0 || e < 0) return ''
  return html.slice(s + startMark.length, e).trim()
}

fs.mkdirSync(outDir, { recursive: true })

for (const page of PAGES) {
  const html = fs.readFileSync(path.join(studioRoot, page.file), 'utf8')
  const headTail = (() => {
    const endSeo = html.indexOf('<!-- SEO:END -->')
    const headClose = html.indexOf('</head>')
    if (endSeo < 0 || headClose < 0) return ''
    return html.slice(endSeo + '<!-- SEO:END -->'.length, headClose).trim()
  })()

  const payload = {
    id: page.id,
    sourceFile: page.file,
    bodyClass: extractBodyClass(html),
    bodyHtml: extractBodyInner(html),
    jsonLd: extractJsonLd(html),
    seoRaw: extractBetween(html, '<!-- SEO:BEGIN -->', '<!-- SEO:END -->'),
    headTail,
  }
  const outFile = path.join(outDir, `${page.id}.json`)
  fs.writeFileSync(outFile, JSON.stringify(payload))
  console.log('wrote', path.relative(root, outFile), 'bodyClass=', payload.bodyClass)
}