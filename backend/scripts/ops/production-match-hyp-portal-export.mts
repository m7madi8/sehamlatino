/**
 * Match Seham pending Hyp orders against a Hyp merchant-portal transaction export (CSV).
 * Does not call undocumented APIs or mutate Seham.
 *
 * Export from portal should include merchant order ref (Order / הזמנה), txn Id, amount, currency, status.
 *
 * Usage:
 *   npx tsx scripts/ops/production-match-hyp-portal-export.mts path/to/hyp-export.csv
 */
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import pg from 'pg'

const csvPath = process.argv[2]?.trim()
if (!csvPath || !fs.existsSync(csvPath)) {
  console.error('Usage: production-match-hyp-portal-export.mts <portal-export.csv>')
  process.exit(1)
}

const raw = fs.readFileSync(csvPath, 'utf8')
const lines = raw.split(/\r?\n/).filter((l) => l.trim())
if (lines.length < 2) {
  console.error('CSV empty or header-only')
  process.exit(1)
}

const header = lines[0]!.split(/[,;\t]/).map((h) => h.trim().toLowerCase())
function col(...names: string[]): number {
  for (const n of names) {
    const i = header.findIndex((h) => h === n || h.includes(n))
    if (i >= 0) return i
  }
  return -1
}
const orderCol = col('order', 'fild1', 'הזמנה', 'מספר הזמנה')
const idCol = col('id', 'transid', 'מספר עסקה', 'transaction')
const amountCol = col('amount', 'סכום')
const coinCol = col('coin', 'מטבע', 'currency')
const statusCol = col('cCode', 'ccode', 'status', 'סטטוס')

if (orderCol < 0 || idCol < 0) {
  console.error('Could not find Order and Id columns in CSV header:', header)
  process.exit(1)
}

const portalRows: Array<{
  orderRef: string
  txnId: string
  amount: string | null
  coin: string | null
  status: string | null
}> = []
for (const line of lines.slice(1)) {
  const cells = line.split(/[,;\t]/)
  const orderRef = cells[orderCol]?.trim()
  const txnId = cells[idCol]?.trim()
  if (!orderRef || !txnId) continue
  portalRows.push({
    orderRef,
    txnId,
    amount: amountCol >= 0 ? cells[amountCol]?.trim() ?? null : null,
    coin: coinCol >= 0 ? cells[coinCol]?.trim() ?? null : null,
    status: statusCol >= 0 ? cells[statusCol]?.trim() ?? null : null,
  })
}

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const dbUrl = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!.trim()
const client = new pg.Client({ connectionString: dbUrl })
await client.connect()

const seham = await client.query(`
  SELECT o.order_reference, o.payment_status::text, o.total_minor, o.currency::text,
         p.id AS payment_id, p.verification_status::text, p.provider_transaction_reference
  FROM orders o
  JOIN payments p ON p.order_id = o.id AND p.provider = 'hyp'
  WHERE o.payment_status IN ('unpaid', 'processing')
     OR p.verification_status = 'unverified'
  ORDER BY o.id`)

await client.end()

const byOrder = new Map(portalRows.map((r) => [r.orderRef.toUpperCase(), r]))
const results = seham.rows.map((row) => {
  const portal = byOrder.get(String(row.order_reference).toUpperCase())
  if (!portal) {
    return {
      orderReference: row.order_reference,
      sehamPaymentStatus: row.payment_status,
      portalMatch: 'no_portal_row_for_order_ref',
    }
  }
  const amountOk =
    portal.amount == null
      ? 'amount_not_in_export'
      : String(row.total_minor) === portal.amount.replace(/\D/g, '')
        ? 'minor_match'
        : 'amount_mismatch_check_major_minor'

  return {
    orderReference: row.order_reference,
    sehamPaymentStatus: row.payment_status,
    sehamTotalMinor: row.total_minor,
    sehamCurrency: row.currency,
    portalTxnId: portal.txnId,
    portalAmount: portal.amount,
    portalCoin: portal.coin,
    portalStatus: portal.status,
    amountCheck: amountOk,
    classification:
      portal.status && /^(0|approved|אושר)/i.test(portal.status)
        ? 'portal_paid_candidate'
        : portal.status
          ? 'portal_not_paid_or_declined'
          : 'portal_status_unknown',
  }
})

console.log(
  JSON.stringify(
    {
      csvPath,
      portalRowCount: portalRows.length,
      sehamOpenCount: seham.rows.length,
      matches: results,
    },
    null,
    2,
  ),
)