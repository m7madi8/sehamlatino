import { config as loadEnv } from 'dotenv'

import { isLocalDatabaseUrl } from './src/lib/database-connection'

/**
 * Integration tests use test.env only.
 * payload.config.ts loads `.env` afterwards without overriding existing keys.
 * test.env sets PAYLOAD_MIGRATING=true, so an unset DATABASE_URL_UNPOOLED would
 * be filled from `.env` and migrations/tests would open that remote database
 * (the previous PostgreSQL connection timeout). Pin every alias to the local
 * test URL before that happens. Production env files are not modified.
 */
loadEnv({ path: 'test.env', override: true })

const databaseUrl = process.env.DATABASE_URL?.trim()
if (!databaseUrl) {
  throw new Error('[vitest] test.env must set DATABASE_URL to the local test database.')
}

let databaseName = ''
try {
  if (!isLocalDatabaseUrl(databaseUrl)) {
    throw new Error('host is not local')
  }
  databaseName = decodeURIComponent(new URL(databaseUrl).pathname.replace(/^\//, ''))
} catch {
  throw new Error(
    '[vitest] Refusing to run tests against a remote database. test.env DATABASE_URL must be a local PostgreSQL URL.',
  )
}

if (!/test|e2e|restore/i.test(databaseName)) {
  throw new Error(
    `[vitest] Refusing database "${databaseName}". Disposable test database names must include test, e2e, or restore.`,
  )
}

const databaseAliases = [
  'DATABASE_URI',
  'DATABASE_URL_UNPOOLED',
  'DATABASE_URI_UNPOOLED',
  'DATABASE_DIRECT_URL',
  'POSTGRES_URL',
  'POSTGRES_URL_NON_POOLING',
] as const

for (const key of databaseAliases) {
  process.env[key] = databaseUrl
}

delete process.env.VERCEL
delete process.env.VERCEL_ENV

const localHost = new URL(databaseUrl).hostname
console.info(`[vitest] database host=${localHost} db=${databaseName} app_env=${process.env.APP_ENV}`)