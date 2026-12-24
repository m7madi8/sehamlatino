/**
 * Regression: advisory locks must not starve the work pool when max=1.
 * Uses the local database only.
 */
process.env.DATABASE_POOL_MAX = '1'

import { config as loadEnv } from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
loadEnv({ path: path.join(backendRoot, '.env.local'), override: true })
process.env.DATABASE_POOL_MAX = '1'
process.env.APP_ENV = process.env.APP_ENV || 'development'

const { isLocalDatabaseUrl } = await import('../../src/lib/database-connection.ts')
const { withPgAdvisoryXactLock, withPgTransaction } = await import('../../src/lib/pg-pool.ts')

const databaseUrl = process.env.DATABASE_URL?.trim() ?? ''
if (!isLocalDatabaseUrl(databaseUrl)) {
  throw new Error('Refusing to run lock-pool verification against a remote database.')
}

const started = Date.now()
await withPgAdvisoryXactLock(
  async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1), $2)', ['lock-pool-verify', 1])
  },
  async () => {
    await withPgTransaction(async (client) => {
      await client.query('SELECT 1')
    })
  },
)

console.log(JSON.stringify({ ok: true, ms: Date.now() - started, poolMax: process.env.DATABASE_POOL_MAX }))
process.exit(0)
