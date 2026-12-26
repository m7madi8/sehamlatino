import { execSync } from 'node:child_process'
import pg from 'pg'

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const dbUrl = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!
const client = new pg.Client({ connectionString: dbUrl })
await client.connect()
const r = await client.query(`SELECT id, email FROM users ORDER BY id ASC LIMIT 1`)
await client.end()
console.log(JSON.stringify(r.rows[0] ?? null))