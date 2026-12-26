/**
 * Read-only: audit open Hyp payment attempts and classify reconciliation category.
 */
import { execSync } from 'node:child_process'
import pg from 'pg'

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

function ageHours(createdAt: Date | string): number {
  const t = createdAt instanceof Date ? createdAt.getTime() : new Date(createdAt).getTime()
  return Math.round((Date.now() - t) / (3600 * 1000))
}

type Category =
  | 'no_evidence'
  | 'settled'
  | 'hyp_approved_unsettled'
  | 'verification_failed_or_inconsistent'
  | 'insufficient_evidence'

function classify(row: {
  order_payment_status: string
  order_status: string
  payment_status: string
  verification_status: string
  provider_transaction_reference: string | null
}): Category {
  const proof =
    row.verification_status === 'verified' || row.verification_status === 'merchant_verified'
  if (row.order_payment_status === 'paid' && proof) return 'settled'
  if (row.verification_status === 'failed' || row.order_payment_status === 'failed') {
    return 'verification_failed_or_inconsistent'
  }
  if (
    row.order_payment_status === 'paid' &&
    !proof &&
    row.verification_status !== 'unverified'
  ) {
    return 'verification_failed_or_inconsistent'
  }
  if (row.order_payment_status === 'paid' && !proof) {
    return 'verification_failed_or_inconsistent'
  }
  if (row.provider_transaction_reference && !proof && row.order_payment_status !== 'paid') {
    return 'hyp_approved_unsettled'
  }
  if (
    row.payment_status === 'initiated' &&
    row.verification_status === 'unverified' &&
    ['unpaid', 'processing'].includes(row.order_payment_status)
  ) {
    return 'no_evidence'
  }
  return 'insufficient_evidence'
}

const rows = await client.query(`
  SELECT
    o.id AS order_id,
    o.order_reference,
    o.payment_status::text AS order_payment_status,
    o.order_status::text AS order_status,
    o.fulfillment_status::text AS fulfillment_status,
    o.total_minor,
    o.currency::text AS currency,
    o.registration_request_id,
    rr.request_reference AS reg_request_reference,
    o.created_at AS order_created_at,
    p.id AS payment_id,
    p.status::text AS payment_status,
    p.verification_status::text AS verification_status,
    p.provider_transaction_reference,
    p.provider_session_reference,
    p.created_at AS payment_created_at,
    oi.product_type::text AS product_type,
    (SELECT COUNT(*)::int FROM commerce_invoices ci WHERE ci.order_id = o.id) AS invoice_count,
    (SELECT COUNT(*)::int FROM notification_outbox n
       WHERE n.event_reference = o.order_reference
          OR (rr.request_reference IS NOT NULL AND n.event_reference = rr.request_reference)
    ) AS outbox_count
  FROM payments p
  INNER JOIN orders o ON o.id = p.order_id
  LEFT JOIN registration_requests rr ON rr.id = o.registration_request_id
  LEFT JOIN LATERAL (
    SELECT product_type FROM orders_items WHERE _parent_id = o.id ORDER BY _order ASC LIMIT 1
  ) oi ON true
  WHERE p.provider = 'hyp'
    AND (
      o.payment_status IN ('unpaid', 'processing')
      OR p.status IN ('initiated')
      OR p.verification_status IN ('unverified', 'failed')
      OR (o.payment_status = 'paid' AND p.verification_status NOT IN ('verified', 'merchant_verified'))
    )
  ORDER BY p.created_at DESC
`)

const settledCheck = await client.query(`
  SELECT o.order_reference, p.verification_status::text, p.provider_transaction_reference
  FROM orders o
  JOIN payments p ON p.order_id = o.id AND p.provider = 'hyp'
  WHERE o.payment_status = 'paid'
    AND p.verification_status IN ('verified', 'merchant_verified')
`)

const table = rows.rows.map((r) => {
  const category = classify(r)
  return {
    category,
    orderReference: r.order_reference,
    requestReference: r.reg_request_reference ?? null,
    productType: r.product_type ?? null,
    amountMinor: r.total_minor,
    currency: r.currency,
    paymentAttemptId: r.payment_id,
    paymentCreatedAt: r.payment_created_at,
    orderCreatedAt: r.order_created_at,
    ageHours: ageHours(r.payment_created_at),
    txnMasked: maskTxn(r.provider_transaction_reference),
    verificationStatus: r.verification_status,
    orderPaymentStatus: r.order_payment_status,
    paymentRecordStatus: r.payment_status,
    invoiceCount: r.invoice_count,
    outboxCount: r.outbox_count,
    fulfillmentStatus: r.fulfillment_status,
  }
})

const byCategory: Record<Category, number> = {
  no_evidence: 0,
  settled: 0,
  hyp_approved_unsettled: 0,
  verification_failed_or_inconsistent: 0,
  insufficient_evidence: 0,
}
for (const row of table) byCategory[row.category]++

await client.end()

console.log(
  JSON.stringify(
    {
      auditedAt: new Date().toISOString(),
      openHypAttemptCount: table.length,
      settledPaidHypCount: settledCheck.rowCount,
      categoryCounts: byCategory,
      rows: table,
    },
    null,
    2,
  ),
)