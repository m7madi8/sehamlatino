import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

function extract(bodyHtml: string): string {
  const d = bodyHtml.indexOf('</dialog>')
  const f = bodyHtml.indexOf('<footer class="sl-footer"')
  return bodyHtml.slice(d + '</dialog>'.length, f).trim()
}

const pairs = [
  ['about.ar', 'about.html'],
  ['about.en', 'en/about.html'],
  ['classes.ar', 'classes.html'],
  ['classes.en', 'en/classes.html'],
  ['coaching.ar', 'coaching.html'],
  ['coaching.en', 'en/coaching.html'],
] as const

for (const [jsonId, relFile] of pairs) {
  const fileHtml = fs.readFileSync(path.join(root, 'seham-studio', relFile), 'utf8')
  const json = JSON.parse(
    fs.readFileSync(path.join(root, 'backend/src/studio/content', `${jsonId}.json`), 'utf8'),
  ) as { bodyHtml: string }
  const a = extract(fileHtml)
  const b = extract(json.bodyHtml)
  console.log(jsonId, 'match', a === b, 'fileLen', a.length, 'jsonLen', b.length)
}