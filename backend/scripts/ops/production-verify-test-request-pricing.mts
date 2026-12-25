/**
 * Read-only: verify promo pricing for REG-20261224-DE229D2F36 (no approval/payment).
 */
import { execSync } from 'node:child_process'
import pg from 'pg'

import { resolvePromoCheckoutAmounts } from '../../src/lib/promo-discount.js'

const REF = 'REG-20261224-DE229D2F36'

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!
const client = new pg.Client({ connectionString: line })
await client.connect()

const row = await client.query<{
  id: number
  request_reference: string
  status: string
  promo_code: string | null
  email: string
  full_name: string
  whatsapp_e164: string
  service_snapshot: { slug?: string; pricingMode?: string }
}>(
  `SELECT id, request_reference, status::text, promo_code, email, full_name, whatsapp_e164, service_snapshot
   FROM registration_requests WHERE request_reference = $1`,
  [REF],
)

const promo = await client.query<{
  code: string
  percent_off: string
  discount_kind: string
  enabled: boolean
  course_slug: string
}>(
  `SELECT code, percent_off::text, discount_kind::text, enabled, course_slug
   FROM promo_codes WHERE UPPER(TRIM(code)) = 'LATINO5VIP' LIMIT 1`,
)

const price = await client.query<{ price_minor: string; currency: string }>(
  `SELECT cp.amount_minor::text AS price_minor, cp.currency::text AS currency
   FROM courses c
   JOIN courses_pricing cp ON cp._parent_id = c.id
   WHERE c.slug = 'bachata-lady-style' AND cp.currency = 'ILS'
   LIMIT 1`,
)

const orders = await client.query(
  `SELECT id FROM orders WHERE registration_request_id = (SELECT id FROM registration_requests WHERE request_reference = $1)`,
  [REF],
)

await client.end()

const req = row.rows[0]
const subtotalMinor = Number(price.rows[0]?.price_minor ?? 0)
const currency = (price.rows[0]?.currency ?? 'ILS') as 'ILS'
const promoRow = promo.rows[0]
let pricing: ReturnType<typeof resolvePromoCheckoutAmounts> | null = null
if (promoRow && subtotalMinor > 0) {
  pricing = resolvePromoCheckoutAmounts(promoRow, currency, subtotalMinor)
}

const ilsDisplay = (minor: number) => `${(minor / 100).toFixed(2)} ₪`

console.log(
  JSON.stringify(
    {
      request: req,
      catalog: price.rows[0],
      promo: promoRow,
      expectedAtPaymentIssue: pricing
        ? {
            subtotalMinor,
            discountMinor: pricing.discountMinor,
            totalMinor: pricing.totalMinor,
            subtotalDisplay: ilsDisplay(subtotalMinor),
            totalDisplay: ilsDisplay(pricing.totalMinor),
            matches335Agorot: pricing.totalMinor === 335,
          }
        : null,
      linkedOrdersCount: orders.rowCount,
      noHypSessionExpected: orders.rowCount === 0,
    },
    null,
    2,
  ),
)