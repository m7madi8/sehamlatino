/**
 * One-off: enable unified registration checkout for bachata-lady-style on Production.
 * Does not change prices — only purchasable + fixed registration pricing mode.
 */
import { execSync } from 'node:child_process'
import pg from 'pg'

const out = execSync('neon connection-string production --project-id autumn-glitter-07142316', {
  encoding: 'utf8',
  env: { ...process.env, NODE_OPTIONS: '--use-system-ca' },
})
const line = out.split(/\r?\n/).find((l) => l.trim().startsWith('postgres'))!
const client = new pg.Client({ connectionString: line })
await client.connect()
const before = await client.query(
  `SELECT slug, purchasable, registration_pricing_mode::text AS mode, status FROM courses WHERE slug = 'bachata-lady-style'`,
)
const upd = await client.query(
  `UPDATE courses
   SET purchasable = true,
       registration_pricing_mode = 'fixed'::enum_service_pricing_mode
   WHERE slug = 'bachata-lady-style'
   RETURNING slug, purchasable, registration_pricing_mode::text AS mode, status`,
)
const pricing = await client.query(
  `SELECT currency, amount_minor FROM courses_pricing WHERE _parent_id = (SELECT id FROM courses WHERE slug = 'bachata-lady-style')`,
)
const visibility = await client.query(
  `SELECT slug, visibility, audience_eligibility FROM courses WHERE slug = 'bachata-lady-style'`,
)
await client.end()
console.log(
  JSON.stringify({ before: before.rows, after: upd.rows, pricing: pricing.rows, visibility: visibility.rows }, null, 2),
)