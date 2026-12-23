/**
 * Read-only homepage image audit (sizes from disk, URLs from index.html).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import sharp from 'sharp'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const studioImg = path.join(root, 'seham-studio/img')
const html = fs.readFileSync(path.join(root, 'seham-studio/index.html'), 'utf8')
const srcs = [...html.matchAll(/\ssrc="(img\/[^"]+)"/g)].map((m) => m[1])

async function meta(rel: string) {
  const p = path.join(root, 'seham-studio', rel.replace(/^\//, ''))
  if (!fs.existsSync(p)) return { rel, missing: true }
  const st = fs.statSync(p)
  const m = await sharp(p).metadata()
  return {
    rel,
    kb: Math.round(st.size / 1024),
    w: m.width,
    h: m.height,
  }
}

const rows = await Promise.all(srcs.map(meta))
console.log(JSON.stringify(rows.sort((a, b) => (b.kb ?? 0) - (a.kb ?? 0)), null, 2))