/**
 * One-off helper: trim copied classes HTML into path-specific pages.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const studio = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../seham-studio')

function between(html: string, start: string, end: string): string {
  const s = html.indexOf(start)
  const e = html.indexOf(end, s)
  if (s < 0 || e < 0) throw new Error(`missing markers ${start}`)
  return html.slice(s, e)
}

function replaceBlock(html: string, start: string, end: string, insert: string): string {
  const s = html.indexOf(start)
  const e = html.indexOf(end, s)
  if (s < 0 || e < 0) throw new Error(`missing block ${start}`)
  return html.slice(0, s) + insert + html.slice(e)
}

function patch(
  file: string,
  patches: Array<[string | RegExp, string]>,
) {
  const p = path.join(studio, file)
  let html = fs.readFileSync(p, 'utf8')
  html = html.replace(/lady-style-paths\.css\?v=lsp-\d+/g, 'lady-style-paths.css?v=lsp-6')
  for (const [from, to] of patches) {
    html = typeof from === 'string' ? html.replace(from, to) : html.replace(from, to)
  }
  fs.writeFileSync(p, html)
}

const backAr = `<a class="lsp-back" href="classes.html">← كل مسارات الوجاهي</a>\n`
const backEn = `<a class="lsp-back" href="classes.html">← All in-person paths</a>\n`

// --- AR individual ---
{
  let html = fs.readFileSync(path.join(studio, 'classes-individual.html'), 'utf8')
  html = html.replace(/<title>.*?<\/title>/, '<title>ليدي ستايل فردي — وجاهي | سهام لاتينو</title>')
  html = html.replace(
    /<meta name="description" content="[^"]*"\/>/,
    '<meta name="description" content="دروس خاصة وورشة لصديقتين — باتشاتا ليدي ستايل في الناصرة، على مستواك ووتيرتك"/>',
  )
  html = html.replace(/classes\.html/g, (m, offset, s) => {
    const slice = s.slice(Math.max(0, offset - 40), offset + 20)
    if (slice.includes('canonical') || slice.includes('og:url') || slice.includes('alternate'))
      return 'classes-individual.html'
    return m
  })
  html = html.replace('href="en/classes.html"', 'href="en/classes-individual.html"')
  html = html.replace(
    /<h1 id="classes-hero-title">.*?<\/h1>/,
    '<h1 id="classes-hero-title">فردي — ليدي ستايل وجاهي</h1>',
  )
  html = html.replace(
    /<p class="lsp-hero__lede">.*?<\/p>/,
    '<p class="lsp-hero__lede">دروس خاصة بس إلك، وورشة لصديقتين في الناصرة — التفاصيل والأسعار أدناه</p>',
  )
  html = replaceBlock(
    html,
    '  <section class="lsp-paths"',
    '  <section class="lsp-path lsp-shell" id="individual"',
    backAr,
  )
  html = replaceBlock(
    html,
    '  <section class="lsp-path lsp-shell" id="groups"',
    '  <!-- ========== COUPLES ========== -->',
    '',
  )
  html = replaceBlock(html, '  <!-- ========== COUPLES ========== -->', '</main>', '')
  fs.writeFileSync(path.join(studio, 'classes-individual.html'), html)
}

// --- AR groups ---
{
  let html = fs.readFileSync(path.join(studio, 'classes-groups.html'), 'utf8')
  html = html.replace(/<title>.*?<\/title>/, '<title>ليدي ستايل مجموعات — وجاهي | سهام لاتينو</title>')
  html = html.replace(
    /<meta name="description" content="[^"]*"\/>/,
    '<meta name="description" content="دورة مبتدئات وورشة شركات — باتشاتا ليدي ستايل في حيفا والمجموعات"/>',
  )
  for (const needle of [
    'link rel="canonical" href="https://www.sehamlatino.co/classes.html"',
    'hreflang="ar" href="https://www.sehamlatino.co/classes.html"',
    'hreflang="en" href="https://www.sehamlatino.co/en/classes.html"',
    'property="og:url" content="https://www.sehamlatino.co/classes.html"',
  ]) {
    html = html.replace('classes.html', 'classes-groups.html').replace('en/classes.html', 'en/classes-groups.html')
  }
  html = html.replace('href="en/classes.html"', 'href="en/classes-groups.html"')
  html = html.replace(
    /<h1 id="classes-hero-title">.*?<\/h1>/,
    '<h1 id="classes-hero-title">مجموعات — ليدي ستايل وجاهي</h1>',
  )
  html = html.replace(
    /<p class="lsp-hero__lede">.*?<\/p>/,
    '<p class="lsp-hero__lede">دورة للمبتدئات وورشة لموظفات الشركات — التفاصيل والأسعار أدناه</p>',
  )
  html = replaceBlock(
    html,
    '  <section class="lsp-paths"',
    '  <section class="lsp-path lsp-shell" id="individual"',
    backAr,
  )
  html = replaceBlock(
    html,
    '  <section class="lsp-path lsp-shell" id="individual"',
    '  <section class="lsp-path lsp-shell" id="groups"',
    '',
  )
  html = replaceBlock(html, '  <!-- ========== COUPLES ========== -->', '</main>', '')
  fs.writeFileSync(path.join(studio, 'classes-groups.html'), html)
}

// --- AR couples ---
{
  let html = fs.readFileSync(path.join(studio, 'classes-couples.html'), 'utf8')
  html = html.replace(/<title>.*?<\/title>/, '<title>رقص الأزواج — وجاهي | سهام لاتينو</title>')
  html = html.replace(
    /<meta name="description" content="[^"]*"\/>/,
    '<meta name="description" content="دروس خصوصية، ورشة، ودورة مجموعة للأزواج — وجاهي مع سهام لاتينو"/>',
  )
  html = html.replace(/classes\.html/g, 'classes-couples.html')
  html = html.replace(/en\/classes-couples\.html/g, 'en/classes-couples.html')
  html = html.replace('href="en/classes-couples.html"', 'href="en/classes-couples.html"')
  html = html.replace(
    /<h1 id="classes-hero-title">.*?<\/h1>/,
    '<h1 id="classes-hero-title">للأزواج — وجاهي</h1>',
  )
  html = html.replace(
    /<p class="lsp-hero__lede">.*?<\/p>/,
    '<p class="lsp-hero__lede">دروس خصوصية، ورشة، دورة مجموعة، وورشة شركات — التفاصيل والأسعار أدناه</p>',
  )
  html = replaceBlock(
    html,
    '  <section class="lsp-paths"',
    '  <!-- ========== COUPLES ========== -->',
    backAr,
  )
  fs.writeFileSync(path.join(studio, 'classes-couples.html'), html)
}

// --- EN (mirror) ---
for (const [base, title, desc, h1, lede, back, groupsOnly, couplesOnly] of [
  [
    'classes-individual',
    'Lady Style individual — in person | Seham Latino',
    'Private lessons and a two-friends workshop — Bachata Lady Style in Nazareth, at your pace',
    'Individual — Lady Style in person',
    'Private lessons just for you and a two-friends workshop in Nazareth — details and prices below',
    backEn,
    false,
    false,
  ],
  [
    'classes-groups',
    'Lady Style groups — in person | Seham Latino',
    'Beginners course and company workshop — Bachata Lady Style in Haifa and groups',
    'Groups — Lady Style in person',
    'A beginners course and a company teams workshop — details and prices below',
    backEn,
    true,
    false,
  ],
  [
    'classes-couples',
    'Couples dance — in person | Seham Latino',
    'Private lessons, workshop, and group course for couples — in person with Seham Latino',
    'Couples — in person',
    'Private packages, workshop, group course, and team sessions — details below',
    backEn,
    false,
    true,
  ],
] as const) {
  const file = `en/${base}.html`
  let html = fs.readFileSync(path.join(studio, file), 'utf8')
  html = html.replace(/<title>.*?<\/title>/, `<title>${title}</title>`)
  html = html.replace(/<meta name="description" content="[^"]*"\/>/, `<meta name="description" content="${desc}"/>`)
  html = html.replace(/classes\.html/g, `${base}.html`)
  html = html.replace(`href="../${base}.html" lang="ar"`, `href="../${base}.html" lang="ar"`)
  html = html.replace('<h1 id="classes-hero-title">Lady Style — in person</h1>', `<h1 id="classes-hero-title">${h1}</h1>`)
  html = html.replace(/<p class="lsp-hero__lede">.*?<\/p>/, `<p class="lsp-hero__lede">${lede}</p>`)
  if (couplesOnly) {
    html = replaceBlock(html, '  <section class="lsp-paths"', '  <!-- ========== COUPLES ========== -->', back)
  } else {
    html = replaceBlock(
      html,
      '  <section class="lsp-paths"',
      '  <section class="lsp-path lsp-shell" id="individual"',
      back,
    )
    if (groupsOnly) {
      html = replaceBlock(
        html,
        '  <section class="lsp-path lsp-shell" id="individual"',
        '  <section class="lsp-path lsp-shell" id="groups"',
        '',
      )
    } else {
      html = replaceBlock(
        html,
        '  <section class="lsp-path lsp-shell" id="groups"',
        '  <!-- ========== COUPLES ========== -->',
        '',
      )
    }
    html = replaceBlock(html, '  <!-- ========== COUPLES ========== -->', '</main>', '')
  }
  fs.writeFileSync(path.join(studio, file), html)
}

console.log('split classes pages OK')