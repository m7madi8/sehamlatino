/**
 * Read-only: registration request + linked orders/payments for approval failure diagnosis.
 */
import { execSync } from 'node:child_process'
import pg from 'pg'

const REF = process.argv[2] || 'REG-20261224-DE229D2F36'

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!
const client = new pg.Client({ connectionString: line })
await client.connect()

const reg = await client.query(
  `SELECT rr.id, rr.request_reference, rr.status::text, rr.email, rr.promo_code, rr.payment_link_url,
          rr.linked_order_id, rr.linked_student_id, rr.service_snapshot,
          rr.approval_snapshot_final_price_minor
   FROM registration_requests rr WHERE rr.request_reference = $1`,
  [REF],
)

const regId = reg.rows[0]?.id
const orders = regId
  ? await client.query(
      `SELECT o.id, o.order_reference, o.student_id, o.registration_request_id,
              o.payment_status::text, o.order_status::text, o.subtotal_minor, o.discount_minor, o.total_minor,
              o.created_at, o.customer_snapshot
       FROM orders o
       WHERE o.registration_request_id = $1 OR o.id = (SELECT linked_order_id FROM registration_requests WHERE id = $1)
       ORDER BY o.id`,
      [regId],
    )
  : { rows: [] }

const payments =
  orders.rows.length > 0
    ? await client.query(
        `SELECT p.id, p.order_id, p.status::text, p.verification_status::text, p.amount_minor,
                o.order_reference
         FROM payments p
         JOIN orders o ON o.id = p.order_id
         WHERE p.order_id = ANY($1::int[])
         ORDER BY p.id`,
        [orders.rows.map((r: { id: number }) => r.id)],
      )
    : { rows: [] }

const students = reg.rows[0]?.email
  ? await client.query(`SELECT id, email FROM students WHERE lower(email) = lower($1) LIMIT 3`, [
      reg.rows[0].email,
    ])
  : { rows: [] }

await client.end()
console.log(
  JSON.stringify(
    {
      registration: reg.rows[0] ?? null,
      studentsByEmail: students.rows,
      orders: orders.rows,
      payments: payments.rows,
    },
    null,
    2,
  ),
)