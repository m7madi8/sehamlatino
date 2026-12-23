/**
 * Fail if app code imports home.*.json for rendering.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const appRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src')
const bad: string[] = []

function walk(dir: string) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name)
    if (fs.statSync(p).isDirectory()) walk(p)
    else if (/\.(ts|tsx)$/.test(name)) {
      const text = fs.readFileSync(p, 'utf8')
      if (/home\.(ar|en)\.json|studio\/content\/home/.test(text)) bad.push(p)
    }
  }
}

walk(appRoot)
if (bad.length) {
  console.error('Do not import home JSON snapshots in app code:', bad)
  process.exit(1)
}
console.log('studio-no-json-home-render OK')