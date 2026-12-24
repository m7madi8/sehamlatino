const keys = [
  'DATABASE_URI',
  'DATABASE_URL',
  'DATABASE_URI_UNPOOLED',
  'DATABASE_URL_UNPOOLED',
  'POSTGRES_URL',
  'POSTGRES_URL_NON_POOLING',
]
const out = {}
for (const k of keys) {
  const v = process.env[k]
  if (!v) continue
  try {
    const u = new URL(v.replace(/^postgresql:/, 'postgres:'))
    out[k] = { host: u.hostname, db: u.pathname.slice(1) }
  } catch {
    out[k] = 'unparseable'
  }
}
console.log(JSON.stringify({ variables: out }, null, 2))