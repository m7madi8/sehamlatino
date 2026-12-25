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
  `SELECT id, request_reference, status, service_kind::text AS service_kind,
          promo_code, full_name, email, whatsapp_e164, location, gender::text AS gender,
          created_at
   FROM registration_requests
   WHERE email = 'test@example.com'
   ORDER BY id DESC
   LIMIT 3`,
)
const snap = await client.query(
  `SELECT id, service_snapshot FROM registration_requests WHERE email = 'test@example.com' ORDER BY id DESC LIMIT 1`,
)
await client.end()
console.log(JSON.stringify({ rows: r.rows, serviceSnapshot: snap.rows[0]?.service_snapshot }, null, 2))