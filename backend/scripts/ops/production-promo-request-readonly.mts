/**
 * Read-only: registration requests with promo + linked order/payment/outbox.
 */
import { execSync } from 'node:child_process'
import pg from 'pg'

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!
const client = new pg.Client({ connectionString: line })
await client.connect()

const requests = await client.query(`
  SELECT rr.id,
         rr.request_reference,
         rr.status::text AS status,
         rr.promo_code,
         rr.payment_link_url,
         rr.linked_order_id,
         o.order_reference,
         o.subtotal_minor,
         o.discount_minor,
         o.total_minor,
         o.currency::text AS currency,
         p.id AS payment_id,
         p.status::text AS payment_status,
         p.amount_minor AS payment_amount_minor,
         p.verification_status::text AS payment_verification
  FROM registration_requests rr
  LEFT JOIN orders o ON o.id = rr.linked_order_id
  LEFT JOIN LATERAL (
    SELECT id, status, amount_minor, verification_status
    FROM payments
    WHERE order_id = o.id
    ORDER BY id DESC
    LIMIT 1
  ) p ON true
  WHERE rr.promo_code IS NOT NULL AND btrim(rr.promo_code) <> ''
  ORDER BY rr.id DESC
  LIMIT 8`)

const outbox = await client.query(`
  SELECT id, event_reference, notification_type::text, status::text, recipient, created_at
  FROM notification_outbox
  WHERE notification_type::text ILIKE '%registration%'
  ORDER BY id DESC
  LIMIT 15`)

await client.end()
console.log(JSON.stringify({ requests: requests.rows, outbox: outbox.rows }, null, 2))