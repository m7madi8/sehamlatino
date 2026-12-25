import { execSync } from 'node:child_process'
import pg from 'pg'

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!
const host = (() => {
  try {
    return new URL(line.replace(/^postgres:\/\//, 'postgresql://')).hostname
  } catch {
    return 'unknown'
  }
})()
console.log(JSON.stringify({ dbHost: host }, null, 2))
const client = new pg.Client({ connectionString: line })
await client.connect()
const meta = await client.query(
  `SELECT (SELECT COUNT(*)::int FROM courses) AS courses_n,
          (SELECT COUNT(*)::int FROM service_offerings) AS so_n,
          (SELECT COUNT(*)::int FROM private_lesson_offerings) AS pl_n,
          (SELECT COUNT(*)::int FROM registration_requests) AS rr_n,
          (SELECT COUNT(*)::int FROM promo_codes) AS promo_n`,
)
console.log(JSON.stringify({ tableCounts: meta.rows[0] }, null, 2))
const pl = await client.query(
  `SELECT slug, default_price_minor::int AS amount_minor, status
   FROM private_lesson_offerings ORDER BY default_price_minor ASC NULLS LAST LIMIT 10`,
)
const so = await client.query(
  `SELECT slug, kind, pricing_mode, default_price_minor::int AS amount_minor, status
   FROM service_offerings ORDER BY default_price_minor ASC NULLS LAST LIMIT 10`,
)
const cr = await client.query(`SELECT id, slug, purchasable, status FROM courses LIMIT 10`)
const pricing = await client.query(
  `SELECT _parent_id, currency, amount_minor FROM courses_pricing ORDER BY amount_minor ASC NULLS LAST LIMIT 20`,
)
const promos = await client.query(
  `SELECT code, percent_off, course_slug, repeatable_per_student, enabled FROM promo_codes`,
)
await client.end()
console.log(
  JSON.stringify(
    { privateLessonOfferings: pl.rows, serviceOfferings: so.rows, courses: cr.rows, coursesPricing: pricing.rows, promos: promos.rows },
    null,
    2,
  ),
)