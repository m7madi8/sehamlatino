/**
 * READ-ONLY inspection of the database configured in `.env` only (ignores `.env.local`).
 * Requires ALLOW_NEON_READONLY_INSPECT=true. No DDL/DML. No credentials in output.
 */
import { config as loadDotenv } from 'dotenv'
import path from 'node:path'
import pg from 'pg'

import { isLocalDatabaseUrl, isNeonHost, parseDatabaseUrl } from '../../src/lib/database-connection.ts'

const backendRoot = path.resolve(import.meta.dirname, '../..')
for (const key of [
  'DATABASE_URL',
  'DATABASE_URI',
  'DATABASE_URL_UNPOOLED',
  'DATABASE_URI_UNPOOLED',
  'DATABASE_DIRECT_URL',
  'POSTGRES_URL',
  'POSTGRES_URL_NON_POOLING',
]) {
  delete process.env[key]
}
loadDotenv({ path: path.join(backendRoot, '.env') })

if (process.env.ALLOW_NEON_READONLY_INSPECT !== 'true') {
  console.error(
    '[inspect] Set ALLOW_NEON_READONLY_INSPECT=true to run read-only inspection of .env DATABASE_* target.',
  )
  process.exit(1)
}

const url =
  process.env.DATABASE_URL_UNPOOLED?.trim() ||
  process.env.DATABASE_URL?.trim() ||
  process.env.DATABASE_URI?.trim()
if (!url) {
  console.error('[inspect] No DATABASE_URL in .env')
  process.exit(1)
}

const parsed = parseDatabaseUrl(url, 'DATABASE_URL')
const summary = {
  host: parsed.hostname,
  port: parsed.port || '5432',
  database: decodeURIComponent(parsed.pathname.replace(/^\//, '')),
  neon: isNeonHost(parsed.hostname),
  local: isLocalDatabaseUrl(url),
  appEnv: process.env.APP_ENV ?? '(unset)',
  serverUrl: process.env.SERVER_URL ?? '(unset)',
}

const client = new pg.Client({
  connectionString: url,
  connectionTimeoutMillis: 20_000,
  statement_timeout: 10_000,
})
await client.connect()

try {
  const migrations = await client.query<{ name: string; batch: string }>(
    `SELECT name, batch::text FROM payload_migrations WHERE name LIKE '20261224%' OR name = 'dev' ORDER BY id`,
  )
  const regMigrations = await client.query(
    `SELECT name FROM payload_migrations WHERE name IN (
      '20261224_100000_unified_registration',
      '20261224_110000_registration_collection_tables'
    )`,
  )
  const tables = await client.query<{ relname: string | null }>(
    `SELECT relname FROM pg_catalog.pg_class c
     JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relname IN ('service_offerings', 'registration_requests')
     ORDER BY 1`,
  )
  const migrationCount = await client.query<{ n: string }>(
    'SELECT COUNT(*)::text AS n FROM payload_migrations',
  )

  console.log(
    JSON.stringify(
      {
        target: summary,
        payloadMigrationsTotal: migrationCount.rows[0]?.n,
        registrationMigrationRows: regMigrations.rows.map((r) => r.name),
        recentMigrationSample: migrations.rows,
        registrationTablesPresent: tables.rows.map((r) => r.relname).filter(Boolean),
        vercelHint:
          'Compare this Neon endpoint host to Vercel project Settings → Environment (Development / Preview / Production) DATABASE_URI.',
      },
      null,
      2,
    ),
  )
} finally {
  await client.end()
}