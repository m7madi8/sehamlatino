/**
 * Read-only: order reconciliation context (audit, payments, enrollments, invoices).
 * Usage: npx tsx scripts/ops/production-read-order-reconcile-context.mts SEA-20261226-1F65A0B51A
 */
import { execSync } from 'node:child_process'
import pg from 'pg'

const orderRef = process.argv[2]?.trim()
if (!orderRef) {
  console.error('Usage: production-read-order-reconcile-context.mts <order_reference>')
  process.exit(1)
}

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

const order = await client.query(
  `SELECT id, order_reference, student_id, registration_request_id,
          order_status::text, payment_status::text, fulfillment_status::text,
          currency::text, subtotal_minor, discount_minor, total_minor,
          pricing_snapshot, customer_snapshot, created_at, updated_at
   FROM orders WHERE order_reference = $1`,
  [orderRef],
)
const orderId = order.rows[0]?.id as number | undefined

const payments = orderId
  ? await client.query(`SELECT * FROM payments WHERE order_id = $1 ORDER BY id`, [orderId])
  : { rows: [] }

const audits = await client.query(
  `SELECT id, event, subject_type::text, subject_id, metadata, created_at
   FROM security_audit_logs
   WHERE metadata::text LIKE $1
   ORDER BY id DESC LIMIT 30`,
  [`%${orderRef}%`],
)

const enrollments = orderId
  ? await client.query(
      `SELECT e.id, e.source::text AS source, e.course_id, c.slug AS course_slug
       FROM enrollments e
       JOIN orders o ON o.id = $1
       LEFT JOIN courses c ON c.id = e.course_id
       WHERE e.student_id = o.student_id`,
      [orderId],
    )
  : { rows: [] }

const invoices = orderId
  ? await client.query(`SELECT id, order_id, invoice_number, created_at FROM commerce_invoices WHERE order_id = $1`, [
      orderId,
    ])
  : { rows: [] }

const outbox = await client.query(
  `SELECT id, event_reference, notification_type::text, status::text, created_at, sent_at
   FROM notification_outbox
   WHERE event_reference = $1 OR event_reference LIKE $2
   ORDER BY id DESC LIMIT 20`,
  [orderRef, `%${orderRef}%`],
)

await client.end()

console.log(
  JSON.stringify(
    {
      orderReference: orderRef,
      order: order.rows,
      payments: payments.rows,
      securityAuditLogs: audits.rows,
      enrollmentsForOrderStudent: enrollments.rows,
      invoices: invoices.rows,
      notificationOutbox: outbox.rows,
    },
    null,
    2,
  ),
)