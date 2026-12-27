import { execSync } from 'node:child_process'
import pg from 'pg'

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!.trim()
const client = new pg.Client({ connectionString: line })
await client.connect()
const { rows } = await client.query(`
  SELECT o.order_reference,
         o.payment_status::text AS payment_status,
         i.invoice_number,
         n.status::text AS invoice_email_status,
         n.provider_reference
  FROM orders o
  LEFT JOIN commerce_invoices i ON i.order_id = o.id
  LEFT JOIN notification_outbox n ON n.event_reference = 'invoice_email:' || o.order_reference
  WHERE o.registration_request_id IS NOT NULL
    AND o.payment_status = 'paid'
  ORDER BY o.updated_at DESC
  LIMIT 40
`)
await client.end()
console.log(JSON.stringify(rows, null, 2))