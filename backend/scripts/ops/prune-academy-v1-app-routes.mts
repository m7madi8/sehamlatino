/**
 * Remove per-route App Router files after handlers were copied to src/server/academy-v1/.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const v1 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src/app/api/academy/v1')
const keep = path.normalize(path.join(v1, '[[...segments]]', 'route.ts'))

function walk(dir: string): void {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name)
    const st = fs.statSync(full)
    if (st.isDirectory()) {
      walk(full)
      continue
    }
    if (name !== 'route.ts') continue
    if (path.normalize(full) === keep) continue
    fs.unlinkSync(full)
    console.log('removed', path.relative(v1, full))
  }
}

walk(v1)