import { execSync } from 'node:child_process'
import pg from 'pg'

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!
const client = new pg.Client({ connectionString: line })
await client.connect()

const promos = await client.query(`
  SELECT code,
         enabled,
         percent_off,
         course_slug,
         discount_kind::text AS discount_kind,
         fixed_final_price_minor,
         max_total_redemptions,
         repeatable_per_student
  FROM promo_codes
  WHERE enabled = true
  ORDER BY upper(trim(code))`)

await client.end()
console.log(JSON.stringify(promos.rows, null, 2))