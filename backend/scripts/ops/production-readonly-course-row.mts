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
const courseCols = await client.query(
  `SELECT column_name FROM information_schema.columns WHERE table_name = 'courses' ORDER BY ordinal_position`,
)
const pricingCols = await client.query(
  `SELECT column_name FROM information_schema.columns WHERE table_name = 'courses_pricing' ORDER BY ordinal_position`,
)
const course = await client.query(`SELECT * FROM courses WHERE slug = 'bachata-lady-style'`)
const locales = await client.query(`SELECT _locale, title FROM courses_locales WHERE _parent_id = $1`, [
  course.rows[0]?.id,
])
const pricing = await client.query(`SELECT * FROM courses_pricing WHERE _parent_id = $1 ORDER BY _order`, [
  course.rows[0]?.id,
])
const emailOutbox = await client.query(
  `SELECT status, count(*)::int AS n FROM notification_outbox GROUP BY status ORDER BY status`,
)
const unique = await client.query(
  `SELECT conname, pg_get_constraintdef(oid) AS def
   FROM pg_constraint
   WHERE conrelid IN (
     'service_offerings'::regclass,
     'private_lesson_offerings'::regclass,
     'gift_products'::regclass
   )`,
)
await client.end()
const safeCourse = course.rows[0]
  ? Object.fromEntries(
      Object.entries(course.rows[0]).filter(([k]) =>
        [
          'id',
          'slug',
          'status',
          'visibility',
          'audience_eligibility',
          'registration_pricing_mode',
          'featured',
          'sort_order',
        ].includes(k),
      ),
    )
  : null
console.log(
  JSON.stringify(
    {
      courseCols: courseCols.rows.map((r) => r.column_name),
      pricingCols: pricingCols.rows.map((r) => r.column_name),
      course: safeCourse,
      locales: locales.rows,
      pricing: pricing.rows,
      emailOutbox: emailOutbox.rows,
      unique: unique.rows,
    },
    null,
    2,
  ),
)
