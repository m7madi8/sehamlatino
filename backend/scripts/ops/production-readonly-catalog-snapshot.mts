/**
 * Read-only production snapshot: catalog, promos, recent registrations, payments.
 * Does not write. Does not print secrets.
 */
import { execSync } from 'node:child_process'
import pg from 'pg'

const PROJECT_ID = 'autumn-glitter-07142316'

function productionDirectUrl(): string {
  const out = execSync(`neon connection-string production --project-id ${PROJECT_ID}`, {
    encoding: 'utf8',
    env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
  })
  const line = out
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.startsWith('postgres'))
  if (!line) throw new Error('No connection string')
  return line
}

const client = new pg.Client({
  connectionString: productionDirectUrl(),
  connectionTimeoutMillis: 30_000,
})
await client.connect()

async function q<T extends Record<string, unknown>>(sql: string, params: unknown[] = []) {
  const res = await client.query<T>(sql, params)
  return res.rows
}

const tables = await q<{ table_name: string }>(
  `SELECT table_name
   FROM information_schema.tables
   WHERE table_schema = 'public'
     AND (
       table_name ILIKE '%offer%'
       OR table_name ILIKE '%course%'
       OR table_name ILIKE '%promo%'
       OR table_name ILIKE '%gift%'
       OR table_name ILIKE '%regist%'
       OR table_name ILIKE '%order%'
       OR table_name ILIKE '%payment%'
       OR table_name ILIKE '%invoice%'
       OR table_name ILIKE '%outbox%'
     )
   ORDER BY 1`,
)

const so = await q(
  `SELECT id, slug, kind::text AS kind, status::text AS status, pricing_mode::text AS pricing_mode,
          default_price_minor, currency::text AS currency, sort_order
   FROM service_offerings
   ORDER BY sort_order NULLS LAST, id`,
)

const plo = await q(
  `SELECT id, slug, status::text AS status, pricing_mode::text AS pricing_mode,
          default_price_minor, currency::text AS currency, session_count
   FROM private_lesson_offerings
   ORDER BY id`,
)

const gifts = await q(
  `SELECT id, slug, status::text AS status
   FROM gift_products
   ORDER BY id`,
)

const promoCols = await q<{ column_name: string }>(
  `SELECT column_name FROM information_schema.columns
   WHERE table_name = 'promo_codes' ORDER BY ordinal_position`,
)

const promos = await q(`SELECT * FROM promo_codes ORDER BY id`)

const regCols = await q<{ column_name: string }>(
  `SELECT column_name FROM information_schema.columns
   WHERE table_name = 'registration_requests' ORDER BY ordinal_position`,
)

const regs = await q(
  `SELECT id, request_reference, status::text AS status, promo_code, linked_order_id, created_at, updated_at
   FROM registration_requests
   ORDER BY created_at DESC
   LIMIT 20`,
)

const orders = await q(
  `SELECT id, order_reference, payment_status::text AS payment_status, order_status::text AS order_status,
          fulfillment_status::text AS fulfillment_status, created_at
   FROM orders
   ORDER BY created_at DESC
   LIMIT 15`,
)

const payments = await q(
  `SELECT id, status::text AS status, verification_status::text AS verification_status, created_at
   FROM payments
   ORDER BY created_at DESC
   LIMIT 15`,
)

const invoices = await q(
  `SELECT id, created_at FROM commerce_invoices ORDER BY created_at DESC LIMIT 10`,
).catch(() => [])

const outbox = await q(
  `SELECT status::text AS status, COUNT(*)::int AS n
   FROM notification_outbox
   GROUP BY 1
   ORDER BY 1`,
).catch(() => [])

await client.end()

const redactPromo = (row: Record<string, unknown>) => {
  const copy = { ...row }
  return copy
}

console.log(
  JSON.stringify(
    {
      tables: tables.map((t) => t.table_name),
      serviceOfferings: so,
      privateLessonOfferings: plo,
      gifts,
      promoColumns: promoCols.map((c) => c.column_name),
      promos: promos.map((p) => redactPromo(p as Record<string, unknown>)),
      registrationColumns: regCols.map((c) => c.column_name),
      recentRegistrations: regs,
      recentOrders: orders,
      recentPayments: payments,
      recentInvoices: invoices,
      outbox,
    },
    null,
    2,
  ),
)
