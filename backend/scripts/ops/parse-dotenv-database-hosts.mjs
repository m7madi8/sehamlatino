import fs from 'node:fs'

const file = process.argv[2]
if (!file) {
  console.error('usage: node parse-dotenv-database-hosts.mjs <path>')
  process.exit(1)
}
const text = fs.readFileSync(file, 'utf8')
const keys = [
  'DATABASE_URI',
  'DATABASE_URL',
  'DATABASE_URI_UNPOOLED',
  'DATABASE_URL_UNPOOLED',
]
const out = {}
for (const line of text.split(/\r?\n/)) {
  if (!line || line.startsWith('#')) continue
  const eq = line.indexOf('=')
  if (eq < 0) continue
  const name = line.slice(0, eq)
  if (!keys.includes(name)) continue
  const raw = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '')
  if (!raw) continue
  try {
    const u = new URL(raw.replace(/^postgresql:/, 'postgres:'))
    out[name] = { host: u.hostname, db: u.pathname.slice(1) }
  } catch {
    out[name] = 'unparseable'
  }
}
console.log(JSON.stringify({ file, variables: out }, null, 2))