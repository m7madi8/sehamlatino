import pg from 'pg'

import { getEnv } from '@/lib/env'

let pool: pg.Pool | null = null

export function getPgPool(): pg.Pool {
  if (!pool) {
    const env = getEnv()
    pool = new pg.Pool({
      connectionString: env.DATABASE_URL,
      max: env.DATABASE_POOL_MAX,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: env.DATABASE_URL.includes('sslmode=require') ? { rejectUnauthorized: true } : undefined,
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
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}