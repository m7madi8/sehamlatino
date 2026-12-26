/**
 * Read-only deep audit for known pending Hyp orders (invoices, outbox, audits, enrollments).
 * Usage: npx tsx scripts/ops/production-hyp-pending-detail-readonly.mts [SEA-... ...]
 */
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import pg from 'pg'

const defaultRefs = [
  'SEA-20261226-1F65A0B51A',
  'SEA-20261226-A64A987FF4',
  'SEA-20261225-B94421B0FF',
  'SEA-20261225-A5A77EFC36',
  'SEA-20261224-A78E65E1F0',
  'SEA-20261224-1D1BABACE3',
  'SEA-20261221-486417FE35',
  'SEA-20261216-A5603AB5F2',
]

const refs = process.argv.slice(2).length ? process.argv.slice(2) : defaultRefs

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const dbUrl = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!.trim()
const client = new pg.Client({ connectionString: dbUrl })
await client.connect()

function maskTxn(id: string | null): string | null {
  if (!id) return null
  const s = String(id).trim()
  if (s.length <= 4) return '****'
  return `${s.slice(0, 3)}***${s.slice(-3)}`
}

const details = []
for (const orderRef of refs) {
  const order = await client.query(
    `SELECT o.id, o.order_reference, o.payment_status::text, o.order_status::text,
            o.fulfillment_status::text, o.total_minor, o.currency::text, o.student_id,
            o.registration_request_id, o.created_at,
            rr.request_reference, rr.status::text AS reg_status
     FROM orders o
     LEFT JOIN registration_requests rr ON rr.id = o.registration_request_id
     WHERE o.order_reference = $1`,
    [orderRef],
  )
  if (!order.rows[0]) {
    details.push({ orderReference: orderRef, error: 'order_not_found' })
    continue
  }
  const o = order.rows[0]
  const payments = await client.query(
    `SELECT id, status::text, verification_status::text, provider_transaction_reference,
            amount_minor, currency::text, created_at, updated_at
     FROM payments WHERE order_id = $1 AND provider = 'hyp' ORDER BY id`,
    [o.id],
  )
  const items = await client.query(
    `SELECT product_type::text, title_snapshot, slug_snapshot, line_total_minor, currency::text
     FROM orders_items WHERE _parent_id = $1 ORDER BY _order`,
    [o.id],
  )
  const invoices = await client.query(
    `SELECT invoice_number, amount_minor, currency::text, issued_at FROM commerce_invoices WHERE order_id = $1`,
    [o.id],
  )
  const outbox = await client.query(
    `SELECT id, notification_type::text, status::text, event_reference, recipient,
            created_at, sent_at, failure_reason
     FROM notification_outbox
     WHERE event_reference = $1 OR ($2::text IS NOT NULL AND event_reference = $2)
     ORDER BY id`,
    [orderRef, o.request_reference],
  )
  const audits = await client.query(
    `SELECT id, event, subject_type, created_at,
            (metadata - 'redirectQuery' - 'query' - 'signedQuery') AS metadata_safe
     FROM security_audit_logs
     WHERE metadata::text ILIKE $1 OR subject_id::text = $2
     ORDER BY created_at DESC LIMIT 15`,
    [`%${orderRef}%`, String(o.id)],
  )
  let enrollments: unknown[] = []
  if (o.student_id) {
    const en = await client.query(
      `SELECT e.id, e.status::text, c.slug AS course_slug
       FROM enrollments e
       JOIN courses c ON c.id = e.course_id
       WHERE e.student_id = $1 AND e.created_at >= $2::timestamptz - interval '1 day'`,
      [o.student_id, o.created_at],
    )
    enrollments = en.rows
  }
  details.push({
    orderReference: orderRef,
    order: {
      id: o.id,
      paymentStatus: o.payment_status,
      orderStatus: o.order_status,
      fulfillmentStatus: o.fulfillment_status,
      totalMinor: o.total_minor,
      currency: o.currency,
      createdAt: o.created_at,
      requestReference: o.request_reference,
      regStatus: o.reg_status,
    },
    items: items.rows,
    payments: payments.rows.map((p) => ({
      ...p,
      provider_transaction_reference: maskTxn(p.provider_transaction_reference),
    })),
    invoices: invoices.rows,
    notificationOutbox: outbox.rows.map((r) => ({
      id: r.id,
      notificationType: r.notification_type,
      status: r.status,
      eventReference: r.event_reference,
      recipient: r.recipient ? `${String(r.recipient).slice(0, 2)}***` : null,
      createdAt: r.created_at,
      sentAt: r.sent_at,
      failureReason: r.failure_reason,
    })),
    auditEventCount: audits.rows.length,
    auditEvents: audits.rows.map((a) => ({ event: a.event, createdAt: a.created_at })),
    enrollmentsNearOrder: enrollments,
  })
}

const dupTxn = await client.query(`
  SELECT provider_transaction_reference, array_agg(DISTINCT o.order_reference) AS orders
  FROM payments p JOIN orders o ON o.id = p.order_id
  WHERE provider = 'hyp' AND provider_transaction_reference IS NOT NULL
    AND btrim(provider_transaction_reference) <> ''
  GROUP BY 1 HAVING COUNT(*) > 1`)

await client.end()
const report = {
  auditedAt: new Date().toISOString(),
  orderRefs: refs,
  duplicateHypTxnRefs: dupTxn.rows.map((r) => ({
    txnMasked: maskTxn(r.provider_transaction_reference),
    orders: r.orders,
  })),
  details,
}
const outPath = new URL('../../../.tmp-hyp-pending-detail.json', import.meta.url)
fs.mkdirSync(new URL('../../../.tmp', import.meta.url), { recursive: true })
fs.writeFileSync(outPath, JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))