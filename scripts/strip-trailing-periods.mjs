/**
 * One-off: remove terminal . or Arabic ۔ from marketing copy (titles, sentences).
 * Run from repo root: node scripts/strip-trailing-periods.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const stats = {
  filesChanged: 0,
  strips: 0,
  examples: [],
  skipped: [],
}

function stripTerminalPeriod(text) {
  if (typeof text !== 'string' || text.length === 0) return text
  const trailingWs = text.match(/\s+$/)?.[0] ?? ''
  const core = text.slice(0, text.length - trailingWs.length)
  if (core.endsWith('...') || core.endsWith('…')) return text
  const last = core.slice(-1)
  if (last !== '.' && last !== '۔') return text
  return core.slice(0, -1) + trailingWs
}

function recordExample(before, after) {
  const b = before.trim()
  const a = after.trim()
  if (b === a) return
  if (stats.examples.length >= 12) return
  if (stats.examples.some((e) => e.before === b)) return
  stats.examples.push({ before: b, after: a })
}

function bumpStrip(before, after) {
  if (before !== after) {
    stats.strips += 1
    recordExample(before, after)
  }
  return after
}

function shouldSkipQuotedString(inner) {
  if (!inner.includes(' ') && !/[\u0600-\u06FF]/.test(inner)) {
    if (/^[\w./@-]+$/.test(inner)) return true
  }
  if (/^https?:\/\//i.test(inner)) return true
  if (/^[\w./-]+\.(html|css|js|tsx?|jsx?|mts|json|jpg|jpeg|png|webp|svg|woff2)(\?.*)?$/i.test(inner))
    return true
  return false
}

const COPY_ATTRS = new Set(['content', 'placeholder', 'alt', 'aria-label'])
const SKIP_ATTR_CTX = /\s(href|src|class|id|rel|type|name|for|action|method|lang|dir|charset|crossorigin|decoding|fetchpriority|loading|width|height|sizes|srcset|viewBox|xmlns|fill|stroke|d|transform|points|x|y|rx|ry|cx|cy|r|stroke-width|stroke-linecap|stroke-linejoin|tabindex|role|hidden|expanded|controls|current|data-[\w-]+)=/i

function processHtmlLike(html) {
  const blocks = []
  let out = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, (match, tag) => {
    const id = blocks.length
    if (tag.toLowerCase() === 'script' && /type\s*=\s*["']application\/ld\+json["']/i.test(match)) {
      const m = match.match(/^([\s\S]*?<script[^>]*>)([\s\S]*?)(<\/script>[\s\S]*)$/i)
      if (m) {
        try {
          const parsed = JSON.parse(m[2])
          processJsonValue(parsed)
          const jsonText = JSON.stringify(parsed, null, 2)
          match = m[1] + jsonText + m[3]
        } catch {
          /* keep block */
        }
      }
    }
    blocks.push(match)
    return `\u0000HTMLBLOCK${id}\u0000`
  })

  out = out.replace(/<title\b[^>]*>([\s\S]*?)<\/title>/gi, (_m, inner) => {
    const next = bumpStrip(inner, stripTerminalPeriod(inner))
    return _m.replace(inner, next)
  })

  out = out.replace(
    /<([a-z][a-z0-9-]*)\b([^>]*)>/gi,
    (full, _tag, attrs) => {
      let newAttrs = attrs
      const attrRe = /\s([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*("([^"]*)"|'([^']*)')/g
      let match
      while ((match = attrRe.exec(attrs)) !== null) {
        const attrName = match[1].toLowerCase()
        const rawVal = match[3] ?? match[4]
        if (!COPY_ATTRS.has(attrName) && attrName !== 'title') continue
        if (attrName === 'content' && /\bproperty\s*=/.test(attrs) === false && /\bname\s*=/.test(attrs)) {
          /* meta content without name/property unlikely copy */
        }
        if (SKIP_ATTR_CTX.test(match[0])) continue
        const stripped = stripTerminalPeriod(rawVal)
        if (stripped !== rawVal) {
          bumpStrip(rawVal, stripped)
          const quoted = match[2].startsWith('"')
            ? `"${stripped.replace(/"/g, '&quot;')}"`
            : `'${stripped.replace(/'/g, "&#39;")}'`
          newAttrs = newAttrs.replace(match[0], ` ${attrName}=${quoted}`)
        }
      }
      return full.replace(attrs, newAttrs)
    },
  )

  out = out.replace(/>([^<]+)</g, (segment, text) => {
    if (!text.trim()) return segment
    const trimmed = text.trim()
    if (trimmed !== '.' && trimmed !== '۔' && /^[\s\d.,:;+\-()/\\#%&|]+$/.test(trimmed)) return segment
    const stripped = stripTerminalPeriod(text)
    if (stripped === text) return segment
    bumpStrip(text, stripped)
    return `>${stripped}<`
  })

  out = out.replace(/\u0000HTMLBLOCK(\d+)\u0000/g, (_m, id) => blocks[Number(id)])
  return out
}

function processJsonValue(value) {
  if (typeof value === 'string') {
    return bumpStrip(value, stripTerminalPeriod(value))
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      if (typeof value[i] === 'string') {
        value[i] = bumpStrip(value[i], stripTerminalPeriod(value[i]))
      } else {
        processJsonValue(value[i])
      }
    }
    return
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (typeof v === 'string') {
        if (k === 'bodyHtml' || k === 'seoRaw') {
          const next = processHtmlLike(v)
          bumpStrip(v, next)
          value[k] = next
        } else if (k === 'jsonLd') {
          try {
            const parsed = JSON.parse(v)
            processJsonValue(parsed)
            const next = JSON.stringify(parsed, null, 2)
            bumpStrip(v, next)
            value[k] = next
          } catch {
            value[k] = bumpStrip(v, stripTerminalPeriod(v))
          }
        } else {
          value[k] = bumpStrip(v, stripTerminalPeriod(v))
        }
      } else {
        processJsonValue(v)
      }
    }
  }
}

function processJsonFile(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8')
  let data
  try {
    data = JSON.parse(raw)
  } catch (e) {
    stats.skipped.push(`${filePath} (invalid JSON)`)
    return
  }
  const beforeStrips = stats.strips
  processJsonValue(data)
  if (stats.strips === beforeStrips) return
  fs.writeFileSync(filePath, JSON.stringify(data) + '\n', 'utf8')
  stats.filesChanged += 1
}

function processHtmlFile(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8')
  const beforeStrips = stats.strips
  const next = processHtmlLike(raw)
  if (stats.strips === beforeStrips && next === raw) return
  fs.writeFileSync(filePath, next, 'utf8')
  stats.filesChanged += 1
}

function processTsTsxFile(filePath) {
  let content = fs.readFileSync(filePath, 'utf8')
  const beforeStrips = stats.strips

  content = content.replace(/`(?:\\.|[^`\\])*`/gs, (lit) => {
    const inner = lit.slice(1, -1)
    if (inner.includes('<') && inner.includes('>')) {
      const processed = processHtmlLike(inner)
      return processed === inner ? lit : '`' + processed + '`'
    }
    if (shouldSkipQuotedString(inner)) return lit
    const stripped = stripTerminalPeriod(inner)
    if (stripped === inner) return lit
    bumpStrip(inner, stripped)
    return '`' + stripped + '`'
  })

  content = content.replace(/"([^"\\]|\\.)*"/g, (lit) => {
    const inner = lit.slice(1, -1)
    if (shouldSkipQuotedString(inner)) return lit
    const stripped = stripTerminalPeriod(inner)
    if (stripped === inner) return lit
    bumpStrip(inner, stripped)
    return JSON.stringify(stripped)
  })

  content = content.replace(/'([^'\\]|\\.)*'/g, (lit) => {
    const inner = lit.slice(1, -1)
    if (shouldSkipQuotedString(inner)) return lit
    const stripped = stripTerminalPeriod(inner)
    if (stripped === inner) return lit
    bumpStrip(inner, stripped)
    return "'" + stripped.replace(/'/g, "\\'") + "'"
  })

  content = content.replace(/>([^<{}]+)</g, (segment, text) => {
    if (!text.trim()) return segment
    const trimmed = text.trim()
    if (trimmed !== '.' && trimmed !== '۔' && /^[\s\d.,:;+\-()/\\#%&|]+$/.test(trimmed)) return segment
    const stripped = stripTerminalPeriod(text)
    if (stripped === text) return segment
    bumpStrip(text, stripped)
    return `>${stripped}<`
  })

  if (stats.strips === beforeStrips && content === fs.readFileSync(filePath, 'utf8')) return
  fs.writeFileSync(filePath, content, 'utf8')
  stats.filesChanged += 1
}

function walk(dir, filter, handler) {
  if (!fs.existsSync(dir)) return
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name)
    if (ent.isDirectory()) {
      if (ent.name === 'dev' && dir.includes('seham-studio')) continue
      if (ent.name === 'academy-os') continue
      walk(full, filter, handler)
    } else if (filter(full)) handler(full)
  }
}

const studioHtml = path.join(ROOT, 'seham-studio')
walk(studioHtml, (f) => f.endsWith('.html'), processHtmlFile)

const contentDir = path.join(ROOT, 'backend', 'src', 'studio', 'content')
for (const f of fs.readdirSync(contentDir)) {
  if (f.endsWith('.json')) processJsonFile(path.join(contentDir, f))
}

const reactDir = path.join(ROOT, 'backend', 'src', 'studio-react')
walk(reactDir, (f) => /\.(tsx|ts)$/.test(f), processTsTsxFile)

console.log(JSON.stringify(stats, null, 2))