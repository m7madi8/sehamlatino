import fs from 'node:fs'
import path from 'node:path'

const studioRoot = path.resolve(process.cwd(), '..', 'seham-studio')
const link =
  '<link href="css/heading-display-safe.css?v=h1-safe-1" rel="stylesheet"/>'
const linkEn =
  '<link href="../css/heading-display-safe.css?v=h1-safe-1" rel="stylesheet"/>'

function patchFile(file: string) {
  let html = fs.readFileSync(file, 'utf8')
  if (html.includes('heading-display-safe.css')) return false
  const rel = path.relative(studioRoot, file).replace(/\\/g, '/')
  const snippet = rel.startsWith('en/') ? linkEn : link
  if (!html.includes('</head>')) return false
  html = html.replace(/<\/head>/i, `  ${snippet}\n</head>`)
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
console.log(`heading-display-safe injected into ${n} HTML files`)