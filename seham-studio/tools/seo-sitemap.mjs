import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { PUBLIC_PAGES } from '../seo/pages.mjs'
import { absolute } from '../seo/site.mjs'

const studioRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

export function writeSitemap() {
  const urls = []
  for (const page of PUBLIC_PAGES) {
    const ar = absolute(page.path)
    const en = absolute(page.enPath)
    const prio = page.sitemapPriority || '0.5'
    urls.push({ loc: ar, ar, en, prio })
    if (page.enPath !== page.path) {
      urls.push({ loc: en, ar, en, prio })
    }
  }

  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
    '        xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    '',
  ]

  for (const u of urls) {
    lines.push('  <url>')
    lines.push(`    <loc>${u.loc}</loc>`)
    lines.push(`    <xhtml:link rel="alternate" hreflang="ar" href="${u.ar}" />`)
    lines.push(`    <xhtml:link rel="alternate" hreflang="en" href="${u.en}" />`)
    if (u.loc === u.ar) {
      lines.push(`    <xhtml:link rel="alternate" hreflang="x-default" href="${u.ar}" />`)
    }
    lines.push(`    <priority>${u.prio}</priority>`)
    lines.push('  </url>')
    lines.push('')
  }

  lines.push('</urlset>')
  lines.push('')

  const out = path.join(studioRoot, 'sitemap.xml')
  fs.writeFileSync(out, lines.join('\n'))
  console.log('sitemap', out, 'urls', urls.length)
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}`) {
  writeSitemap()
}