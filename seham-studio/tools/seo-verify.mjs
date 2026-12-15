import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { PUBLIC_PAGES, PRIVATE_NOINDEX_FILES } from '../seo/pages.mjs'
import { SITE_ORIGIN } from '../seo/site.mjs'

const studioRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const FORBIDDEN = /sehamlatino\.com/i
let failures = 0

function fail(msg) {
  console.error('FAIL', msg)
  failures += 1
}

function ok(msg) {
  console.log('OK', msg)
}

function read(rel) {
  return fs.readFileSync(path.join(studioRoot, rel), 'utf8')
}

for (const page of PUBLIC_PAGES) {
  for (const [locale, rel] of [
    ['ar', page.arFile],
    ['en', page.enFile],
  ]) {
    const html = read(rel)
    const expectUrl = locale === 'ar' ? `${SITE_ORIGIN}${page.path === '/' ? '/' : page.path}` : `${SITE_ORIGIN}${page.enPath}`
    if (!html.includes('<!-- SEO:BEGIN -->')) fail(`${rel}: missing SEO block`)
    if (FORBIDDEN.test(html)) fail(`${rel}: still references sehamlatino.com`)
    if (!html.includes(`href="${expectUrl}"`) && !html.includes(`href='${expectUrl}'`))
      fail(`${rel}: canonical mismatch expected ${expectUrl}`)
    if (!html.includes('hreflang="ar"') || !html.includes('hreflang="en"') || !html.includes('x-default'))
      fail(`${rel}: hreflang incomplete`)
    if (!html.includes('application/ld+json')) fail(`${rel}: missing JSON-LD`)
    const descCount = (html.match(/name=["']description["']/gi) || []).length
    if (descCount !== 1) fail(`${rel}: expected 1 description meta, got ${descCount}`)
  }
}

for (const rel of PRIVATE_NOINDEX_FILES) {
  const html = read(rel)
  if (!/noindex/i.test(html)) fail(`${rel}: should be noindex`)
  if (FORBIDDEN.test(html)) fail(`${rel}: old domain reference`)
}

const robots = read('robots.txt')
if (!robots.includes(SITE_ORIGIN)) fail('robots.txt: sitemap must use official origin')
if (FORBIDDEN.test(robots)) fail('robots.txt: old domain')

const sitemap = read('sitemap.xml')
if (FORBIDDEN.test(sitemap)) fail('sitemap.xml: old domain')
if (!sitemap.includes('/courses.html')) ok('sitemap includes courses')

if (failures === 0) {
  ok(`all checks passed (${PUBLIC_PAGES.length * 2} public pages)`)
  process.exit(0)
}
process.exit(1)