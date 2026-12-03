import pg from 'pg'

import { buildPgPoolConfig, sanitizeDatabaseError } from '@/lib/database-connection'
import { getEnv } from '@/lib/env'

let pool: pg.Pool | null = null

export function getPgPool(): pg.Pool {
  if (!pool) {
    const env = getEnv()
    pool = new pg.Pool(buildPgPoolConfig(env.DATABASE_URL, process.env))
    pool.on('error', (err: Error) => {
      // Idle client failures must not crash the process, and must not include credentials.
      console.error(`[Seham Academy OS] PostgreSQL pool error: ${sanitizeDatabaseError(err.message)}`)
    })
  }
  return pool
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
