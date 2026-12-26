import { execSync } from 'node:child_process'
import pg from 'pg'

const emailHint = process.argv[2]?.trim() ?? 'eslamhuhu1@gmail.com'
const slug = process.argv[3]?.trim() ?? 'bachata-lady-style'

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!
const c = new pg.Client({ connectionString: line })
await c.connect()

const students = await c.query(
  `SELECT id, email, account_status::text FROM students WHERE email ILIKE $1 ORDER BY id`,
  [`%${emailHint.split('@')[0]}%`],
)
const course = await c.query(`SELECT id, slug FROM courses WHERE slug = $1`, [slug])
const cid = course.rows[0]?.id as number | undefined

const report = []
for (const s of students.rows) {
  const orders = cid
    ? await c.query(
        `SELECT o.id, o.order_reference, o.order_status::text, o.payment_status::text,
                o.fulfillment_status::text, o.expires_at, o.total_minor, o.currency::text, o.created_at
         FROM orders o
         JOIN orders_items oi ON oi._parent_id = o.id
         WHERE o.student_id = $1 AND oi.course_id = $2
         ORDER BY o.id DESC`,
        [s.id, cid],
      )
    : { rows: [] }
  const payments = await c.query(
    `SELECT p.id, p.status::text, p.verification_status::text, p.amount_minor,
            o.order_reference
     FROM payments p
     JOIN orders o ON o.id = p.order_id
     WHERE o.student_id = $1 AND p.provider = 'hyp'
     ORDER BY p.id DESC LIMIT 10`,
    [s.id],
  )
  const enr = cid
    ? await c.query(
        `SELECT id, status::text, source::text, starts_at, expires_at, revoked_at
         FROM enrollments WHERE student_id = $1 AND course_id = $2`,
        [s.id, cid],
      )
    : { rows: [] }
  const idem = await c.query(
    `SELECT idempotency_key, order_id, left(request_fingerprint, 12) AS fp, created_at
     FROM checkout_idempotency WHERE student_id = $1 ORDER BY created_at DESC LIMIT 8`,
    [s.id],
  )
  report.push({
    student: s,
    courseOrders: orders.rows,
    hypPayments: payments.rows,
    enrollments: enr.rows,
    checkoutIdempotency: idem.rows,
  })
}

await c.end()
console.log(JSON.stringify({ courseId: cid, slug, report }, null, 2))