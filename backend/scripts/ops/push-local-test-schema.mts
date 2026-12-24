/**
 * One-shot Drizzle push for disposable local TEST databases only.
 * Creates tables that exist in Payload config but lack SQL migrations (e.g. service-offerings).
 */
import { config as loadEnv } from 'dotenv'
import path from 'node:path'

import { isLocalDatabaseUrl, parseDatabaseUrl } from '../../src/lib/database-connection.ts'

const backendRoot = path.resolve(import.meta.dirname, '../..')
loadEnv({ path: path.join(backendRoot, 'test.env'), override: true })

const databaseUrl = process.env.DATABASE_URL?.trim()
if (!databaseUrl || !isLocalDatabaseUrl(databaseUrl)) {
  throw new Error('[push-local-test-schema] Refusing: DATABASE_URL must be a local PostgreSQL URL (test.env).')
}

const dbName = decodeURIComponent(parseDatabaseUrl(databaseUrl, 'DATABASE_URL').pathname.replace(/^\//, ''))
if (!/test|e2e|restore/i.test(dbName)) {
  throw new Error(`[push-local-test-schema] Refusing database "${dbName}". Use a disposable test database name.`)
}

process.env.APP_ENV = 'development'
for (const key of [
  'DATABASE_URI',
  'DATABASE_URL_UNPOOLED',
  'DATABASE_URI_UNPOOLED',
  'DATABASE_DIRECT_URL',
] as const) {
  process.env[key] = databaseUrl
}

const configMod = await import('../../src/payload.config.ts')
const { getPayload } = await import('payload')

await getPayload({ config: await configMod.default })
console.log(JSON.stringify({ status: 'pushed', database: dbName, host: '127.0.0.1' }))
process.exit(0)