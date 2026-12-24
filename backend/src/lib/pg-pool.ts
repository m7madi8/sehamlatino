import pg from 'pg'

import { buildPgPoolConfig, sanitizeDatabaseError } from '@/lib/database-connection'
import { getEnv } from '@/lib/env'

let pool: pg.Pool | null = null
let lockPool: pg.Pool | null = null

function attachPoolErrorHandler(target: pg.Pool): void {
  target.on('error', (err: Error) => {
    // Idle client failures must not crash the process, and must not include credentials.
    console.error(`[Seham Academy OS] PostgreSQL pool error: ${sanitizeDatabaseError(err.message)}`)
  })
}

export function getPgPool(): pg.Pool {
  if (!pool) {
    const env = getEnv()
    pool = new pg.Pool(buildPgPoolConfig(env.DATABASE_URL, process.env))
    attachPoolErrorHandler(pool)
  }
  return pool
}

/**
 * Advisory locks must not borrow from the work pool. On Vercel that pool defaults
 * to one connection, and approval later opens a second work-pool transaction.
 */
export function getPgLockPool(): pg.Pool {
  if (!lockPool) {
    const env = getEnv()
    const config = buildPgPoolConfig(env.DATABASE_URL, process.env)
    lockPool = new pg.Pool({
      ...config,
      max: 1,
      connectionTimeoutMillis: Math.max(config.connectionTimeoutMillis, 60_000),
    })
    attachPoolErrorHandler(lockPool)
  }
  return lockPool
}

export async function withPgTransaction<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await getPgPool().connect()
  try {
    await client.query('BEGIN')
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  } catch (err) {
    try {
      await client.query('ROLLBACK')
    } catch (rollbackErr) {
      const reason = sanitizeDatabaseError(
        rollbackErr instanceof Error ? rollbackErr.message : rollbackErr,
      )
      console.error(`[Seham Academy OS] PostgreSQL rollback failed: ${reason}`)
    }
    throw err
  } finally {
    client.release()
  }
}

export async function withPgAdvisoryXactLock<T>(
  acquire: (client: pg.PoolClient) => Promise<void>,
  fn: () => Promise<T>,
): Promise<T> {
  const client = await getPgLockPool().connect()
  try {
    await client.query('BEGIN')
    await acquire(client)
    const result = await fn()
    await client.query('COMMIT')
    return result
  } catch (err) {
    try {
      await client.query('ROLLBACK')
    } catch (rollbackErr) {
      const reason = sanitizeDatabaseError(
        rollbackErr instanceof Error ? rollbackErr.message : rollbackErr,
      )
      console.error(`[Seham Academy OS] PostgreSQL rollback failed: ${reason}`)
    }
    throw err
  } finally {
    client.release()
  }
}
