/**
 * Read-only: registration request + notification outbox rows.
 */
import { execSync } from 'node:child_process'
import pg from 'pg'

const REF = process.argv[2] || 'REG-20261224-0B1E7B23F9'

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!
const client = new pg.Client({ connectionString: line })
await client.connect()

const reg = await client.query(
  `SELECT id, request_reference, status::text, email, promo_code, payment_link_url,
          linked_order_id, service_snapshot, approval_snapshot_final_price_minor,
          approval_snapshot_currency, created_at, updated_at
   FROM registration_requests WHERE request_reference = $1`,
  [REF],
)
const regId = reg.rows[0]?.id as number | undefined

const outbox = await client.query(
  `SELECT id, event_reference, notification_type::text, status::text, recipient,
          attempt_count, provider_reference, failure_reason, sent_at, created_at, updated_at,
          payload_summary
   FROM notification_outbox
   WHERE event_reference LIKE '%' || $1 || '%'
      OR (payload_summary IS NOT NULL AND payload_summary::text ILIKE '%' || $1 || '%')
   ORDER BY id`,
  [REF],
)

const orders = regId
  ? await client.query(
      `SELECT id, order_reference, payment_status::text, order_status::text,
              subtotal_minor, discount_minor, total_minor, currency::text
       FROM orders WHERE registration_request_id = $1 OR id = (SELECT linked_order_id FROM registration_requests WHERE id = $1)
       ORDER BY id`,
      [regId],
    )
  : { rows: [] }

await client.end()
console.log(JSON.stringify({ registration: reg.rows[0] ?? null, orders: orders.rows, outbox: outbox.rows }, null, 2))