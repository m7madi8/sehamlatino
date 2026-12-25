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
const tables = [
  'service_offerings',
  'service_offerings_locales',
  'private_lesson_offerings',
  'private_lesson_offerings_locales',
  'gift_products',
  'gift_products_locales',
  'gift_products_pricing',
]
const result: Record<string, unknown> = {}
for (const table of tables) {
  const cols = await client.query(
    `SELECT column_name, data_type, is_nullable, column_default
     FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1
     ORDER BY ordinal_position`,
    [table],
  )
  result[table] = cols.rows
}
await client.end()
console.log(JSON.stringify(result, null, 2))
