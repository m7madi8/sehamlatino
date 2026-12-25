import { execSync } from 'node:child_process'
import pg from 'pg'

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!
const client = new pg.Client({ connectionString: line })
await client.connect()
const reg = await client.query(
  `SELECT id, request_reference, status::text, promo_code, payment_link_url
   FROM registration_requests WHERE request_reference = 'REG-20261224-DE229D2F36'`,
)
const orders = await client.query(
  `SELECT id, order_reference, payment_status::text, subtotal_minor, discount_minor, total_minor,
          registration_request_id, created_at
   FROM orders WHERE registration_request_id = 1 OR order_reference LIKE 'REG-%' OR id > 0
   ORDER BY id DESC LIMIT 10`,
)
await client.end()
console.log(JSON.stringify({ reg: reg.rows, orders: orders.rows }, null, 2))