import { execSync } from 'node:child_process'
import pg from 'pg'

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!
const c = new pg.Client({ connectionString: line })
await c.connect()
const r = await c.query(`
  SELECT o.order_reference, o.student_id, s.email, o.order_status::text, o.payment_status::text,
         o.expires_at, o.total_minor, o.currency::text
  FROM orders o
  JOIN orders_items oi ON oi._parent_id = o.id AND oi.product_type = 'online_course'
  JOIN courses cu ON cu.id = oi.course_id AND cu.slug = 'bachata-lady-style'
  LEFT JOIN students s ON s.id = o.student_id
  WHERE o.order_status = 'pending'
  ORDER BY o.id DESC`)
await c.end()
console.log(JSON.stringify(r.rows, null, 2))