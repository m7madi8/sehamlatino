/**
 * Verify backend/public css/js/vendor match seham-studio after sync.
 * Usage: npm run studio:sync-public && npm run studio:sync-verify
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const studio = path.join(root, 'seham-studio')
const pub = path.join(root, 'backend/public')

const DIRS = ['css', 'js', 'vendor'] as const

function shaFile(p: string): string {
  return createHash('sha256').update(fs.readFileSync(p)).digest('hex')
}

function listFiles(dir: string, base = ''): string[] {
  if (!fs.existsSync(dir)) return []
  const out: string[] = []
  for (const name of fs.readdirSync(dir)) {
    const rel = base ? `${base}/${name}` : name
    const full = path.join(dir, name)
    if (fs.statSync(full).isDirectory()) out.push(...listFiles(full, rel))
    else out.push(rel.replace(/\\/g, '/'))
  }
  return out
}

function main() {
  const errors: string[] = []
  for (const d of DIRS) {
    const sDir = path.join(studio, d)
    const pDir = path.join(pub, d)
    const studioFiles = new Set(listFiles(sDir))
    const pubFiles = new Set(listFiles(pDir))
    for (const rel of studioFiles) {
      const s = path.join(sDir, rel)
      const p = path.join(pDir, rel)
      if (!fs.existsSync(p)) {
        errors.push(`missing in public: ${d}/${rel}`)
        continue
      }
      if (shaFile(s) !== shaFile(p)) {
        errors.push(`hash mismatch: ${d}/${rel}`)
      }
    }
    for (const rel of pubFiles) {
      if (!studioFiles.has(rel)) {
        errors.push(`extra in public (not in studio): ${d}/${rel}`)
      }
    }
  }
  if (errors.length) {
    console.error('studio-sync-verify FAILED')
    errors.forEach((e) => console.error(' -', e))
    process.exit(1)
  }
  console.log('studio-sync-verify OK (css, js, vendor)')
}

main()