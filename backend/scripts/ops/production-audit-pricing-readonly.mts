/**
 * Phase-1 read-only pricing audit (production). No writes.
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

const courses = await q(
  `SELECT c.id, c.slug, cp.currency::text AS currency, cp.amount_minor
   FROM courses c
   LEFT JOIN courses_pricing cp ON cp._parent_id = c.id
   ORDER BY c.id, cp.currency`,
)

const gifts = await q(
  `SELECT g.id, g.slug, gp.currency::text AS currency, gp.amount_minor
   FROM gift_products g
   LEFT JOIN gift_products_pricing gp ON gp._parent_id = g.id
   ORDER BY g.id, gp.currency`,
)

const orders = await q(
  `SELECT o.id, o.order_reference, o.payment_status::text AS payment_status,
          o.subtotal_minor, o.discount_minor, o.total_minor, o.currency::text AS currency,
          o.registration_request_id, o.created_at
   FROM orders o
   ORDER BY o.id`,
)

const items = await q(
  `SELECT oi._parent_id AS order_id, oi.unit_price_minor, oi.line_total_minor, oi.currency::text AS currency,
          oi.title_snapshot, oi.product_type::text AS product_type
   FROM orders_items oi
   ORDER BY oi._parent_id, oi.id`,
)

const pays = await q(
  `SELECT p.id, p.order_id, p.amount_minor, p.currency::text AS currency,
          p.status::text AS status, p.verification_status::text AS verification_status,
          o.order_reference
   FROM payments p
   JOIN orders o ON o.id = p.order_id
   ORDER BY p.id`,
)

const regs = await q(
  `SELECT id, request_reference, status::text AS status, promo_code,
          approval_snapshot_final_price_minor, customer_notes, service_snapshot,
          payment_link_url IS NOT NULL AS has_payment_link, linked_order_id, created_at
   FROM registration_requests
   ORDER BY id`,
)

const vouchers = await q(
  `SELECT id, status::text AS status
   FROM gift_vouchers
   ORDER BY id`,
)

const inv = await q(
  `SELECT i.id, i.order_id, i.amount_minor, i.currency::text AS currency, o.order_reference
   FROM commerce_invoices i
   JOIN orders o ON o.id = i.order_id
   ORDER BY i.id`,
)

function hypAmountFromMinor(minor: number): string {
  const m = Number(minor)
  const majorInteger = Math.floor(m / 100)
  const remainder = m % 100
  if (remainder === 0) return String(majorInteger)
  const frac = String(remainder).padStart(2, '0').replace(/0+$/, '')
  return `${majorInteger}.${frac}`
}

const suspiciousOrders = orders.filter((o) => {
  const total = Number(o.total_minor)
  const cur = String(o.currency)
  if (cur !== 'ILS' || !Number.isFinite(total) || total <= 0) return false
  return total < 10_000
})

console.log(
  JSON.stringify(
    {
      courses,
      gifts,
      serviceOfferingsNote:
        'service_offerings + private_lesson_offerings have default_price_minor NULL in prod; quote_required',
      codePackagePricesAgorot: {
        'lady-style-single': 29000,
        'lady-style-pack-5': 120000,
        'lady-style-pack-10': 190000,
      },
      orders,
      orderItems: items,
      payments: pays.map((p) => ({
        ...p,
        hypAmountIfFromPaymentMinor: hypAmountFromMinor(Number(p.amount_minor)),
      })),
      registrations: regs,
      giftVouchers: vouchers,
      invoices: inv,
      suspiciousIlsOrdersUnder100Shekels: suspiciousOrders,
    },
    null,
    2,
  ),
)

await client.end()