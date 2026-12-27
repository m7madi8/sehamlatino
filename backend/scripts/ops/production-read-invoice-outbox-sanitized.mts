import { execSync } from 'node:child_process'
import pg from 'pg'

const orderRef = process.argv[2]?.trim()
if (!orderRef) {
  console.error('Usage: production-read-invoice-outbox-sanitized.mts <order_reference>')
  process.exit(1)
}

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!.trim()
const client = new pg.Client({ connectionString: line })
await client.connect()
const rows = await client.query(
  `SELECT id, status::text, failure_reason, attempt_count,
          sent_at, provider_reference,
          (payload_summary ? 'invoiceUrl') AS has_invoice_url_key,
          length(coalesce(payload_summary->>'invoiceUrl','')) AS invoice_url_len,
          substring(payload_summary->>'invoiceUrl' from 'https?://[^/]+') AS invoice_url_origin
   FROM notification_outbox
   WHERE event_reference = $1`,
  [`invoice_email:${orderRef}`],
)
await client.end()
console.log(JSON.stringify(rows.rows, null, 2))