import { execSync } from 'node:child_process'
import pg from 'pg'

const from = process.argv[2] ?? '2026-12-26T12:00:00Z'
const to = process.argv[3] ?? '2026-12-27T00:00:00Z'

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out.split(/\r?\n/).map((l) => l.trim()).find((l) => l.startsWith('postgres'))!
const client = new pg.Client({ connectionString: line })
await client.connect()
const r = await client.query(
  `SELECT p.id, p.provider_transaction_reference, p.provider_session_reference, p.status::text,
          p.verification_status::text, p.amount_minor, p.currency::text, o.order_reference, p.created_at
   FROM payments p JOIN orders o ON o.id = p.order_id
   WHERE p.created_at >= $1::timestamptz AND p.created_at < $2::timestamptz
   ORDER BY p.id`,
  [from, to],
)
await client.end()
console.log(JSON.stringify(r.rows, null, 2))