/**
 * Runs `payload migrate` (up only) while holding a Postgres advisory lock.
 * Uses the direct Neon connection, never the pooled host.
 * Does not print credentials. Does not reset, refresh, or delete data.
 */
import '../../src/lib/load-env.ts'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import pg from 'pg'

import { sanitizeDatabaseError, selectActiveDatabaseUrl, resolveDatabaseTargets } from '../../src/lib/database-connection.ts'
import { assertLocalDatabaseOpsAllowed } from '../../src/lib/local-database-guard.ts'

const LOCK_KEY_A = 812345
const LOCK_KEY_B = 678901
const backendRoot = path.resolve(import.meta.dirname, '../..')

function fail(message: string): never {
  console.error(`[migrate] ${message}`)
  process.exit(1)
}

let directUrl: string
try {
  const target = assertLocalDatabaseOpsAllowed(process.env, 'migrate', { migrating: true })
  console.info(
    `[migrate] target host=${target.host} db=${target.database} local=${target.local}`,
  )
  const targets = resolveDatabaseTargets(process.env)
  directUrl = selectActiveDatabaseUrl(targets, true)
} catch (err) {
  fail(sanitizeDatabaseError(err instanceof Error ? err.message : err))
}

const client = new pg.Client({
  connectionString: directUrl,
  connectionTimeoutMillis: 20_000,
  statement_timeout: 20_000,
})

try {
  await client.connect()
} catch (err) {
  fail(`Could not open the direct database connection. ${sanitizeDatabaseError(err instanceof Error ? err.message : err)}`)
}

try {
  const locked = await client.query<{ locked: boolean }>(
    'SELECT pg_try_advisory_lock($1::integer, $2::integer) AS locked',
    [LOCK_KEY_A, LOCK_KEY_B],
  )
  if (!locked.rows[0]?.locked) {
    fail('Another migration holds the lock. Refusing to start a second migration.')
  }

  const child = spawnSync('npx tsx scripts/ops/payload-cli-guard.mts migrate', {
    cwd: backendRoot,
    stdio: 'inherit',
    shell: true,
    env: {
      ...process.env,
      PAYLOAD_MIGRATING: 'true',
    },
  })

  if (child.error) {
    fail(sanitizeDatabaseError(child.error.message))
  }

  process.exitCode = child.status ?? 1
} catch (err) {
  console.error(`[migrate] ${sanitizeDatabaseError(err instanceof Error ? err.message : err)}`)
  process.exitCode = 1
} finally {
  try {
    await client.query('SELECT pg_advisory_unlock($1::integer, $2::integer)', [LOCK_KEY_A, LOCK_KEY_B])
  } catch (err) {
    console.error(
      `[migrate] Could not release the migration lock. It is released when this process exits. ${sanitizeDatabaseError(err instanceof Error ? err.message : err)}`,
    )
  }
  try {
    await client.end()
  } catch {
    // The session end releases the advisory lock.
  }
}
