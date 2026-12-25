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
const cols = await client.query(
  `SELECT table_name, column_name, udt_name
   FROM information_schema.columns
   WHERE table_name IN ('service_offerings_locales','private_lesson_offerings_locales','gift_products_locales')
     AND column_name = '_locale'`,
)
await client.end()
console.log(JSON.stringify(cols.rows, null, 2))
