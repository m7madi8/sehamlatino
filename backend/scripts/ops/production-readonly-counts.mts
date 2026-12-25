import { execSync } from 'node:child_process'
import pg from 'pg'

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out
  .split(/\r?\n/)
  .map((l) => l.trim())
  .find((l) => l.startsWith('postgres'))
if (!line) throw new Error('No connection string')

const client = new pg.Client({ connectionString: line, connectionTimeoutMillis: 30_000 })
await client.connect()

const counts = await client.query(`
  SELECT 'service_offerings' AS t, COUNT(*)::int AS n FROM service_offerings
  UNION ALL SELECT 'private_lesson_offerings', COUNT(*)::int FROM private_lesson_offerings
  UNION ALL SELECT 'gift_products', COUNT(*)::int FROM gift_products
  UNION ALL SELECT 'courses', COUNT(*)::int FROM courses
  UNION ALL SELECT 'lessons', COUNT(*)::int FROM lessons
  UNION ALL SELECT 'students', COUNT(*)::int FROM students
`)
const migrations = await client.query(
  `SELECT name, batch FROM payload_migrations ORDER BY id DESC LIMIT 10`,
)
const courses = await client.query(
  `SELECT id, slug, status::text, visibility::text, purchasable, registration_pricing_mode::text AS mode
   FROM courses`,
)
const pricing = await client.query(
  `SELECT _parent_id, currency::text, amount_minor FROM courses_pricing ORDER BY _parent_id, currency`,
)
await client.end()

console.log(
  JSON.stringify(
    {
      counts: counts.rows,
      migrations: migrations.rows,
      courses: courses.rows,
      pricing: pricing.rows,
    },
    null,
    2,
  ),
)
