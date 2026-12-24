/**
 * Compares local seham_latino migration journal vs critical tables/columns (read-only).
 */
import { config as loadEnv } from 'dotenv'
import path from 'node:path'
import pg from 'pg'

import { isLocalDatabaseUrl } from '../../src/lib/database-connection.ts'

const backendRoot = path.resolve(import.meta.dirname, '../..')
loadEnv({ path: path.join(backendRoot, 'test.env'), override: true })

const url = new URL(process.env.DATABASE_URL ?? '')
url.pathname = '/seham_latino'
if (!isLocalDatabaseUrl(url.toString())) {
  throw new Error('Local seham_latino URL required.')
}

const client = new pg.Client({ connectionString: url.toString() })
await client.connect()

const REQUIRED_TABLES = [
  'courses',
  'orders',
  'private_lesson_offerings',
  'service_offerings',
  'registration_requests',
  'payload_migrations',
]

try {
  const tables = await client.query<{ relname: string }>(
    `SELECT c.relname FROM pg_class c
     JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relkind = 'r'
     AND c.relname = ANY($1::text[])`,
    [REQUIRED_TABLES],
  )
  const present = new Set(tables.rows.map((r) => r.relname))
  const missingTables = REQUIRED_TABLES.filter((t) => !present.has(t))

  const mig = await client.query<{ name: string }>(
    `SELECT name FROM payload_migrations WHERE name <> 'dev' ORDER BY id`,
  )
  const migNames = mig.rows.map((r) => r.name)

  const columns = await client.query<{ column_name: string }>(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'courses'
     AND column_name IN ('audience_eligibility', 'registration_pricing_mode', 'purchasable')`,
  )
  const courseCols = new Set(columns.rows.map((r) => r.column_name))

  console.log(
    JSON.stringify(
      {
        database: 'seham_latino',
        host: '127.0.0.1',
        migrationCount: migNames.length,
        latestMigrations: migNames.slice(-4),
        missingTables,
        courseRegistrationColumns: [...courseCols],
        stampNote:
          missingTables.length === 0
            ? 'Journal claims prior migrations; required registration tables exist.'
            : 'Journal may be ahead of physical schema — re-run migrate or provision from test DB.',
      },
      null,
      2,
    ),
  )
} finally {
  await client.end()
}