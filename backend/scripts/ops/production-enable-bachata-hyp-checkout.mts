/**
 * Enable Hyp direct checkout for bachata-lady-style on Production.
 * Sets commercial_ready and accepted_for_payment — does not change list prices.
 */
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

const beforeCourse = await client.query(
  `SELECT slug, purchasable, commercial_ready, catalog_ready, status, visibility
   FROM courses WHERE slug = 'bachata-lady-style'`,
)
const beforePricing = await client.query(
  `SELECT currency, enabled, accepted_for_payment, amount_minor
   FROM courses_pricing
   WHERE _parent_id = (SELECT id FROM courses WHERE slug = 'bachata-lady-style')
   ORDER BY currency`,
)

const courseUpd = await client.query(
  `UPDATE courses
   SET commercial_ready = true,
       catalog_ready = true,
       purchasable = true,
       visibility = 'public',
       updated_at = now()
   WHERE slug = 'bachata-lady-style'
   RETURNING slug, purchasable, commercial_ready, catalog_ready`,
)

const pricingUpd = await client.query(
  `UPDATE courses_pricing
   SET accepted_for_payment = true
   WHERE _parent_id = (SELECT id FROM courses WHERE slug = 'bachata-lady-style')
     AND enabled = true
   RETURNING currency, enabled, accepted_for_payment, amount_minor`,
)

const afterCourse = await client.query(
  `SELECT slug, purchasable, commercial_ready, catalog_ready FROM courses WHERE slug = 'bachata-lady-style'`,
)
const afterPricing = await client.query(
  `SELECT currency, enabled, accepted_for_payment, amount_minor
   FROM courses_pricing
   WHERE _parent_id = (SELECT id FROM courses WHERE slug = 'bachata-lady-style')
   ORDER BY currency`,
)

await client.end()

console.log(
  JSON.stringify(
    {
      before: { course: beforeCourse.rows, pricing: beforePricing.rows },
      updated: { course: courseUpd.rows, pricing: pricingUpd.rows },
      after: { course: afterCourse.rows, pricing: afterPricing.rows },
    },
    null,
    2,
  ),
)