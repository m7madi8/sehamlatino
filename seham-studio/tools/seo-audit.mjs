/**
 * Read-only SEO inventory for markdown reports (run before apply).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OLD_DOMAIN = /sehamlatino\.com/i

function extract(html, re) {
  const m = html.match(re)
  return m ? m[1].trim() : null
}

function h1(html) {
  const m = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)
  if (!m) return null
  return m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120)
}

function auditFile(rel) {
  const full = path.join(root, rel)
  if (!fs.existsSync(full)) return { file: rel, missing: true }
  const html = fs.readFileSync(full, 'utf8')
  const descs = (html.match(/name=["']description["']/gi) || []).length
  return {
    file: rel,
    title: extract(html, /<title>([^<]*)<\/title>/i),
    metaDescription: extract(html, /<meta\s+name=["']description["']\s+content=["']([^"']*)["']/i),
    themeDescription: extract(html, /<meta\s+content=["']([^"']*)["']\s+name=["']description["']/i),
    canonical: extract(html, /<link\s+rel=["']canonical["']\s+href=["']([^"']*)["']/i),
    robots: extract(html, /<meta\s+name=["']robots["']\s+content=["']([^"']*)["']/i),
    ogTitle: extract(html, /<meta\s+property=["']og:title["']\s+content=["']([^"']*)["']/i),
    hreflangCount: (html.match(/hreflang=/gi) || []).length,
    hasJsonLd: /application\/ld\+json/i.test(html),
    h1: h1(html),
    descriptionTags: descs,
    oldDomainRefs: (html.match(OLD_DOMAIN) || []).length,
    lang: extract(html, /<html[^>]*\blang=["']([^"']+)/i),
    dir: extract(html, /<html[^>]*\bdir=["']([^"']+)/i),
  }
}

const publicAr = [
  'index.html',
  'about.html',
  'online-course.html',
  'courses.html',
  'classes.html',
  'coaching.html',
  'self-training.html',
  'faq.html',
  'contact.html',
  'videos.html',
  'privacy.html',
  'accessibility.html',
]

const rows = []
for (const ar of publicAr) {
  const en = `en/${ar === 'index.html' ? 'index.html' : ar}`
  rows.push({ locale: 'ar', ...auditFile(ar) })
  rows.push({ locale: 'en', ...auditFile(en) })
}

const summary = {
  auditedAt: new Date().toISOString(),
  preferredOrigin: 'https://www.sehamlatino.co (target; not yet applied in audit snapshot)',
  pages: rows,
  issues: [],
}

for (const r of rows) {
  if (r.missing) summary.issues.push(`${r.file}: missing file`)
  if (!r.title || r.title === 'سهام لاتينو' || r.title === 'Seham Latino')
    summary.issues.push(`${r.file}: generic or missing title`)
  if (!r.canonical) summary.issues.push(`${r.file}: no canonical`)
  if (r.hreflangCount < 3 && !r.robots?.includes('noindex')) summary.issues.push(`${r.file}: incomplete hreflang`)
  if (!r.ogTitle && !r.robots?.includes('noindex')) summary.issues.push(`${r.file}: no Open Graph title`)
  if (r.descriptionTags > 1) summary.issues.push(`${r.file}: duplicate meta description (${r.descriptionTags})`)
  if (r.oldDomainRefs > 0) summary.issues.push(`${r.file}: references sehamlatino.com (${r.oldDomainRefs})`)
}

const outJson = path.resolve(root, '..', 'SEO_AUDIT_SNAPSHOT.json')
fs.writeFileSync(outJson, JSON.stringify(summary, null, 2))
console.log('audit rows', rows.length, 'issues', summary.issues.length)
console.log('wrote', outJson)