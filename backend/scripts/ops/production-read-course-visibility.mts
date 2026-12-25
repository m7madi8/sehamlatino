import { execSync } from 'node:child_process'
import pg from 'pg'

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!
const client = new pg.Client({ connectionString: line })
await client.connect()
const r = await client.query(
  `SELECT slug, visibility, status, purchasable, registration_pricing_mode::text AS mode, audience_eligibility FROM courses`,
)
await client.end()
console.log(JSON.stringify(r.rows, null, 2))