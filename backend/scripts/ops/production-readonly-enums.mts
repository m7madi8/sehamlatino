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
const enums = await client.query(
  `SELECT t.typname, e.enumlabel
   FROM pg_type t
   JOIN pg_enum e ON t.oid = e.enumtypid
   WHERE t.typname IN (
     'enum_service_offerings_kind',
     'enum_gift_products_gift_type',
     'enum_gift_products_fulfillment_mode',
     'enum_gift_products_pricing_currency',
     'enum__locales',
     'enum_audience_eligibility'
   )
   ORDER BY t.typname, e.enumsortorder`,
)
await client.end()
console.log(JSON.stringify(enums.rows, null, 2))
