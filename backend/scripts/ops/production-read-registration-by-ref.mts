import { execSync } from 'node:child_process'
import pg from 'pg'

const ref = process.argv[2]?.trim()
if (!ref) {
  console.error('Usage: production-read-registration-by-ref.mts <request_reference>')
  process.exit(1)
}

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out.split(/\r?\n/).map((l) => l.trim()).find((l) => l.startsWith('postgres'))!
const client = new pg.Client({ connectionString: line })
await client.connect()
const r = await client.query(`SELECT * FROM registration_requests WHERE request_reference = $1`, [ref])
await client.end()
const row = r.rows[0]
if (row && typeof row.email === 'string') row.email = '[redacted]'
if (row && typeof row.full_name === 'string') row.full_name = '[redacted]'
if (row && typeof row.whatsapp_e164 === 'string') row.whatsapp_e164 = '[redacted]'
console.log(JSON.stringify(row ?? null, null, 2))