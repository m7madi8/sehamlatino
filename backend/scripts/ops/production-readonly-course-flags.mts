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
const course = await client.query(
  `SELECT id, slug, status, visibility, purchasable, catalog_ready, commercial_ready, featured, audience_eligibility, registration_pricing_mode
   FROM courses WHERE slug = 'bachata-lady-style'`,
)
const indexes = await client.query(
  `SELECT tablename, indexname, indexdef
   FROM pg_indexes
   WHERE tablename IN ('service_offerings','private_lesson_offerings','gift_products')
   ORDER BY tablename, indexname`,
)
await client.end()
console.log(JSON.stringify({ course: course.rows, indexes: indexes.rows }, null, 2))
