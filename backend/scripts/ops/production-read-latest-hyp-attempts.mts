/**
 * Read-only: latest Hyp payments/orders (for post-E2E verification).
 */
import { execSync } from 'node:child_process'
import pg from 'pg'

const limit = Number(process.argv[2] ?? 5)
const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!
const c = new pg.Client({ connectionString: line })
await c.connect()
const rows = await c.query(
  `SELECT o.order_reference, o.payment_status::text, o.created_at,
          p.id AS payment_id, p.verification_status::text, p.status::text AS payment_status,
          p.provider_transaction_reference, oi.product_type::text
   FROM payments p
   JOIN orders o ON o.id = p.order_id
   LEFT JOIN LATERAL (
     SELECT product_type FROM orders_items WHERE _parent_id = o.id ORDER BY _order LIMIT 1
   ) oi ON true
   WHERE p.provider = 'hyp'
   ORDER BY p.id DESC LIMIT $1`,
  [limit],
)
await c.end()
console.log(JSON.stringify({ rows: rows.rows }, null, 2))