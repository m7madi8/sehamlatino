import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const studio = path.join(root, 'seham-studio')
const pages = fs.readdirSync(studio).filter((f) => f.endsWith('.html') && f !== '404.html')

function structuralFingerprint(html) {
  const stripped = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
  const tags = []
  const re =
    /<(section|article|div|header|footer|nav|main|aside|form|dialog|fieldset)(\s[^>]*)?>/gi
  let m
  while ((m = re.exec(stripped))) {
    const tag = m[1]
    const attrs = m[2] || ''
    const cls = attrs.match(/\bclass=["']([^"']*)["']/i)?.[1] || ''
    const id = attrs.match(/\bid=["']([^"']*)["']/i)?.[1] || ''
    const data = [...attrs.matchAll(/\bdata-([a-z0-9-]+)/gi)].map((x) => x[1])
    const key = [tag, id || cls.split(/\s+/).filter(Boolean).slice(0, 3).join('.'), ...data]
      .filter(Boolean)
      .join('|')
    tags.push(key)
  }
  return tags
}

function imgFingerprint(html) {
  return [...html.matchAll(/<img[^>]+>/gi)].map((m) => {
    const s = m[0]
    const src = s.match(/\bsrc=["']([^"']*)["']/i)?.[1] || ''
    const w = s.match(/\bwidth=["']?(\d+)/i)?.[1] || ''
    const h = s.match(/\bheight=["']?(\d+)/i)?.[1] || ''
    const cls = s.match(/\bclass=["']([^"']*)["']/i)?.[1] || ''
    return `${path.basename(src)}|${w}x${h}|${cls}`
  })
}

const rows = []
for (const p of pages) {
  const enPath = path.join(studio, 'en', p)
  if (!fs.existsSync(enPath)) continue
  const arH = fs.readFileSync(path.join(studio, p), 'utf8')
  const enH = fs.readFileSync(enPath, 'utf8')
  const arS = structuralFingerprint(arH)
  const enS = structuralFingerprint(enH)
  const arI = imgFingerprint(arH)
  const enI = imgFingerprint(enH)

  const miss = []
  const extra = []
  const arCounts = new Map()
  const enCounts = new Map()
  for (const k of arS) arCounts.set(k, (arCounts.get(k) || 0) + 1)
  for (const k of enS) enCounts.set(k, (enCounts.get(k) || 0) + 1)
  for (const [k, n] of arCounts) {
    const ne = enCounts.get(k) || 0
    if (ne < n) miss.push(`${k} (ar:${n} en:${ne})`)
  }
  for (const [k, n] of enCounts) {
    const na = arCounts.get(k) || 0
    if (na < n) extra.push(`${k} (en:${n} ar:${na})`)
  }

  const imgMiss = arI.filter((x) => !enI.includes(x))
  const imgExtra = enI.filter((x) => !arI.includes(x))

  if (miss.length || extra.length || imgMiss.length || imgExtra.length) {
    rows.push({
      page: p,
      structMiss: miss.slice(0, 12),
      structExtra: extra.slice(0, 12),
      imgMiss: imgMiss.slice(0, 8),
      imgExtra: imgExtra.slice(0, 8),
      arArabicInEn: (enH.match(/[\u0600-\u06FF]/g) || []).length,
    })
  }
}

console.log(JSON.stringify(rows, null, 2))