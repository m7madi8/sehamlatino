import { execSync } from 'node:child_process'
import pg from 'pg'

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out
  .split(/\r?\n/)
  .map((l) => l.trim())
  .find((l) => l.startsWith('postgres'))
if (!line) throw new Error('No connection string')

const client = new pg.Client({ connectionString: line, connectionTimeoutMillis: 30_000 })
await client.connect()
const req = await client.query(
  `SELECT id, request_reference, status::text, service_kind::text, promo_code,
          course_id, private_lesson_offering_id, studio_offering_id,
          service_snapshot, approval_snapshot_final_price_minor, approval_snapshot_currency,
          payment_link_url IS NOT NULL AS has_payment_link, linked_order_id,
          whatsapp_status::text, created_at, updated_at
   FROM registration_requests
   WHERE request_reference = $1`,
  ['REG-20261224-DE229D2F36'],
)
const history = await client.query(
  `SELECT _order, from_status::text, to_status::text, note, changed_at
   FROM registration_requests_status_history
   WHERE _parent_id = $1
   ORDER BY _order`,
  [req.rows[0]?.id ?? 0],
)
await client.end()
console.log(JSON.stringify({ request: req.rows[0] ?? null, history: history.rows }, null, 2))
