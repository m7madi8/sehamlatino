import { execSync } from 'node:child_process'
import pg from 'pg'

const studentId = Number(process.argv[2])
const enrollmentId = Number(process.argv[3])
if (!studentId) {
  console.error('Usage: production-read-enrollment-timeline.mts <student_id> [enrollment_id]')
  process.exit(1)
}

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out.split(/\r?\n/).map((l) => l.trim()).find((l) => l.startsWith('postgres'))!
const client = new pg.Client({ connectionString: line })
await client.connect()
const enrollments = await client.query(
  `SELECT e.id, e.source::text, e.created_at, c.slug
   FROM enrollments e
   LEFT JOIN courses c ON c.id = e.course_id
   WHERE e.student_id = $1
   ${enrollmentId ? 'AND e.id = $2' : ''}
   ORDER BY e.id`,
  enrollmentId ? [studentId, enrollmentId] : [studentId],
)
const orders = await client.query(
  `SELECT id, order_reference, payment_status::text, created_at, registration_request_id
   FROM orders WHERE student_id = $1 ORDER BY id`,
  [studentId],
)
await client.end()
console.log(JSON.stringify({ enrollments: enrollments.rows, orders: orders.rows }, null, 2))