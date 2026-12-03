import configPromise from '@payload-config'
import { getPayload } from 'payload'

import { sanitizeDatabaseError } from '@/lib/database-connection'

export type DbHealthResult = {
  ok: boolean
  latencyMs?: number
  error?: string
}

/**
 * Verifies PostgreSQL connectivity through Payload's adapter.
 */
export async function checkDatabaseConnection(): Promise<DbHealthResult> {
  const started = Date.now()
  try {
    const config = await configPromise
    const payload = await getPayload({ config })
    await payload.count({ collection: 'users', overrideAccess: true })
    return { ok: true, latencyMs: Date.now() - started }
  } catch (err) {
    const message = sanitizeDatabaseError(err instanceof Error ? err.message : 'Database check failed')
    return { ok: false, latencyMs: Date.now() - started, error: message }
  }
}