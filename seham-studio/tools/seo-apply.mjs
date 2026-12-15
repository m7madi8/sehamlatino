/**
 * Applies centralized SEO blocks to public and private HTML pages.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { PUBLIC_PAGES, PRIVATE_NOINDEX_FILES } from '../seo/pages.mjs'
import {
  buildSeoHeadBlock,
  buildPrivateRobotsBlock,
  stripLegacySeo,
  injectSeoAfterViewport,
} from './seo-build-head.mjs'
import { writeSitemap } from './seo-sitemap.mjs'

const studioRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function applyPublic(fileRel, page, locale) {
  const full = path.join(studioRoot, fileRel)
  let html = fs.readFileSync(full, 'utf8')
  html = stripLegacySeo(html)
  const block = buildSeoHeadBlock({ page, locale, file: fileRel })
  html = injectSeoAfterViewport(html, block)
  fs.writeFileSync(full, html)
  console.log('seo', locale, fileRel)
}

function applyPrivate(fileRel) {
  const full = path.join(studioRoot, fileRel)
  if (!fs.existsSync(full)) return
  let html = fs.readFileSync(full, 'utf8')
  html = stripLegacySeo(html)
  const block = buildPrivateRobotsBlock()
  html = injectSeoAfterViewport(html, block)
  fs.writeFileSync(full, html)
  console.log('noindex', fileRel)
}

function applyExperimentNoindex(globPrefix) {
  for (const name of fs.readdirSync(studioRoot)) {
    if (!name.startsWith(globPrefix) || !name.endsWith('.html')) continue
    const rel = name
    let html = fs.readFileSync(path.join(studioRoot, rel), 'utf8')
    if (html.includes('noindex')) continue
    html = stripLegacySeo(html)
    html = injectSeoAfterViewport(
      html,
      `<!-- SEO:BEGIN -->\n<meta name="robots" content="noindex, nofollow"/>\n<!-- SEO:END -->`,
    )
    fs.writeFileSync(path.join(studioRoot, rel), html)
    console.log('noindex experiment', rel)
  }
}

for (const page of PUBLIC_PAGES) {
  applyPublic(page.arFile, page, 'ar')
  applyPublic(page.enFile, page, 'en')
}

for (const f of PRIVATE_NOINDEX_FILES) applyPrivate(f)

for (const rel of ['membership.html', 'en/membership.html']) {
  applyPrivate(rel)
}

applyExperimentNoindex('seham-')

writeSitemap()
console.log('done')