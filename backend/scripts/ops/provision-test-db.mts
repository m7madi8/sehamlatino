/**
 * Provision an isolated disposable PostgreSQL database for integration tests.
 *
 * Safety:
 * - Refuses Neon / remote hosts (local loopback or docker compose only).
 * - Creates `seham_latino_test` (or DATABASE_URL db name) if missing.
 * - Never touches Neon development/production branches.
 *
 * Preferred flow:
 *   docker compose -f backend/docker-compose.yml up -d postgres
 *   npx tsx scripts/ops/provision-test-db.mts
 *   # then run migrations with test.env DATABASE_URL only
 */
import { config as loadEnv } from 'dotenv'
import path from 'node:path'
import pg from 'pg'

import { isNeonHost, sanitizeDatabaseError } from '../../src/lib/database-connection.ts'

const backendRoot = path.resolve(import.meta.dirname, '../..')
loadEnv({ path: path.join(backendRoot, 'test.env') })

function assertDisposableLocalUrl(databaseUrl: string): URL {
  let url: URL
  try {
    url = new URL(databaseUrl)
  } catch {
    throw new Error('DATABASE_URL is not a valid URL')
  }

  const host = url.hostname.toLowerCase()
  const local =
    host === '127.0.0.1' ||
    host === 'localhost' ||
    host === '::1' ||
    host === '0.0.0.0'

  if (!local) {
    throw new Error(
      `Refusing to provision test DB on non-local host "${host}". Use docker-compose postgres on 127.0.0.1:55432.`,
    )
  }
  if (isNeonHost(host)) {
    throw new Error('Refusing to provision or migrate against a Neon host.')
  }

  const dbName = decodeURIComponent(url.pathname.replace(/^\//, ''))
  if (!/test|e2e|restore/i.test(dbName)) {
    throw new Error(
      `Refusing database name "${dbName}". Disposable DB names must include test, e2e, or restore.`,
    )
  }
  return url
}

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) throw new Error('DATABASE_URL missing (load test.env)')

  const url = assertDisposableLocalUrl(databaseUrl)
  const dbName = decodeURIComponent(url.pathname.replace(/^\//, ''))

  const adminUrl = new URL(url.toString())
  adminUrl.pathname = '/postgres'
  const client = new pg.Client({ connectionString: adminUrl.toString() })
  await client.connect()
  try {
    const exists = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName])
    if ((exists.rowCount ?? 0) === 0) {
      await client.query(`CREATE DATABASE "${dbName}"`)
      console.log(JSON.stringify({ status: 'created', database: dbName, host: url.hostname }))
    } else {
      console.log(JSON.stringify({ status: 'exists', database: dbName, host: url.hostname }))
    }
  } finally {
    await client.end()
  }
}

main().catch((err) => {
  console.error(`[provision-test-db] ${sanitizeDatabaseError(err instanceof Error ? err.message : err)}`)
  process.exit(1)
})
