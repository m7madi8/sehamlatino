/**
 * Read-only production commerce / Hyp reconciliation audit (no writes).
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

const orderSummary = await client.query(`
  SELECT payment_status::text AS payment_status, order_status::text AS order_status,
         fulfillment_status::text AS fulfillment_status, COUNT(*)::int AS n
  FROM orders
  GROUP BY 1, 2, 3
  ORDER BY n DESC`)

const paymentSummary = await client.query(`
  SELECT status::text, verification_status::text, COUNT(*)::int AS n
  FROM payments
  GROUP BY 1, 2
  ORDER BY n DESC`)

const openOrders = await client.query(`
  SELECT id, order_reference, payment_status::text, order_status::text, fulfillment_status::text,
         total_minor, currency::text, registration_request_id, created_at
  FROM orders
  WHERE payment_status != 'paid' OR fulfillment_status = 'unfulfilled'
  ORDER BY id DESC
  LIMIT 30`)

const openPayments = await client.query(`
  SELECT p.id, p.status::text, p.verification_status::text, p.provider_transaction_reference,
          p.amount_minor, o.order_reference, o.payment_status::text AS order_payment
   FROM payments p
   JOIN orders o ON o.id = p.order_id
   WHERE p.status = 'initiated' OR p.verification_status != 'verified'
   ORDER BY p.id DESC
   LIMIT 30`)

const paidOrders = await client.query(`
  SELECT o.id, o.order_reference, o.payment_status::text, o.fulfillment_status::text
   FROM orders o
   WHERE o.payment_status = 'paid'
   ORDER BY o.id DESC
   LIMIT 20`)

const paidWithoutInvoice = await client.query(`
  SELECT o.id, o.order_reference
   FROM orders o
   LEFT JOIN commerce_invoices ci ON ci.order_id = o.id
   WHERE o.payment_status = 'paid' AND ci.id IS NULL
   LIMIT 20`)

const duplicateTxn = await client.query(`
  SELECT provider_transaction_reference, COUNT(*)::int AS c
   FROM payments
   WHERE provider_transaction_reference IS NOT NULL AND btrim(provider_transaction_reference) <> ''
   GROUP BY 1
   HAVING COUNT(*) > 1
   LIMIT 20`)

const registrationRequests = await client.query(`
  SELECT id, request_reference, status::text, promo_code, linked_order_id
   FROM registration_requests
   ORDER BY id DESC
   LIMIT 20`)

const promoLatino = await client.query(`
  SELECT code, percent_off, enabled, course_slug, discount_kind::text, repeatable_per_student
   FROM promo_codes WHERE upper(trim(code)) = 'LATINO5VIP' LIMIT 1`)

await client.end()

console.log(
  JSON.stringify(
    {
      orderSummary: orderSummary.rows,
      paymentSummary: paymentSummary.rows,
      openOrders: openOrders.rows,
      openPayments: openPayments.rows,
      paidOrders: paidOrders.rows,
      paidWithoutInvoice: paidWithoutInvoice.rows,
      duplicateTxn: duplicateTxn.rows,
      registrationRequests: registrationRequests.rows,
      promoLatino: promoLatino.rows[0] ?? null,
    },
    null,
    2,
  ),
)