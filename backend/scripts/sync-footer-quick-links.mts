import fs from 'node:fs'
import path from 'node:path'

const studioRoot = path.resolve(process.cwd(), '..', 'seham-studio')
const arSnippet = fs.readFileSync(
  path.join(studioRoot, 'partials', 'footer-quick-links.ar.html'),
  'utf8',
)
const enSnippet = fs.readFileSync(
  path.join(studioRoot, 'partials', 'footer-quick-links.en.html'),
  'utf8',
)

const arGiftHome = arSnippet.replace('href="index.html#gift"', 'href="#gift"')
const enGiftHome = enSnippet.replace('href="index.html#gift"', 'href="#gift"')

const linksBlockRe =
  /<div class="sl-footer__links">[\s\S]*?<\/div>\s*\n(?=\s*<\/div>\s*\n\s*<div class="sl-footer__bottom">)/

function patchFile(file: string) {
  const rel = path.relative(studioRoot, file).replace(/\\/g, '/')
  const isEn = rel.startsWith('en/')
  const isHome = rel === 'index.html' || rel === 'en/index.html'
  let html = fs.readFileSync(file, 'utf8')
  if (!linksBlockRe.test(html)) {
    console.warn('skip (no footer links block):', rel)
    return false
  }
  const snippet = isEn ? (isHome ? enGiftHome : enSnippet) : isHome ? arGiftHome : arSnippet
  html = html.replace(linksBlockRe, snippet)
  fs.writeFileSync(file, html, 'utf8')
  return true
}

const htmlFiles: string[] = []
function walk(dir: string) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name)
    if (ent.isDirectory() && ent.name !== 'partials') walk(full)
    else if (ent.isFile() && ent.name.endsWith('.html')) htmlFiles.push(full)
  }
}
walk(studioRoot)

let n = 0
for (const file of htmlFiles) {
  if (patchFile(file)) n += 1
}
console.log(`footer quick links synced in ${n} HTML files`)