import type pg from 'pg'

import { withPgTransaction } from '@/lib/pg-pool'

export type RateLimitResult = {
  allowed: boolean
  retryAfterSec?: number
  count: number
}

/**
 * PostgreSQL-backed rate limit bucket (safe for multi-instance deployments).
 */
export async function checkPgRateLimit(
  bucketKey: string,
  limit: number,
  windowMs: number,
): Promise<RateLimitResult> {
  return withPgTransaction(async (client) => {
    return upsertRateLimit(client, bucketKey, limit, windowMs)
  })
}

export async function upsertRateLimit(
  client: pg.PoolClient,
  bucketKey: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): Promise<RateLimitResult> {
  const windowStart = new Date(now)
  const cutoff = new Date(now - windowMs)

  const res = await client.query<{ count: number; window_start: Date }>(
    `INSERT INTO academy_rate_limits (bucket_key, count, window_start)
     VALUES ($1, 1, $2)
     ON CONFLICT (bucket_key) DO UPDATE SET
       count = CASE
         WHEN academy_rate_limits.window_start < $3 THEN 1
         ELSE academy_rate_limits.count + 1
       END,
       window_start = CASE
         WHEN academy_rate_limits.window_start < $3 THEN $2
         ELSE academy_rate_limits.window_start
       END
     RETURNING count, window_start`,
    [bucketKey, windowStart, cutoff],
  )

  const row = res.rows[0]
  const count = row?.count ?? 1
  const ws = row?.window_start ? new Date(row.window_start).getTime() : now
  const resetAt = ws + windowMs

  if (count > limit) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((resetAt - now) / 1000)),
      count,
    }
  }

  return { allowed: true, count }
}

export function studentActionRateLimitKey(studentId: number, action: string): string {
  return `student:${studentId}:${action}`
}