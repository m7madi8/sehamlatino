import type { Payload } from 'payload'

import { getEnv } from '@/lib/env'
import { getPgPool } from '@/lib/pg-pool'

const DEFAULT_STALE_MS = 15 * 60 * 1000

export function notificationProcessingStaleMs(): number {
  const env = getEnv()
  return env.NOTIFICATION_PROCESSING_STALE_MS ?? DEFAULT_STALE_MS
}

/**
 * Reclaims rows stuck in `processing` when `updated_at` is older than NOTIFICATION_PROCESSING_STALE_MS.
 * Active sends renew the lease (heartbeat on `updated_at`) and Resend fetch is capped by
 * RESEND_REQUEST_TIMEOUT_MS (default 120s) — stale defaults (15m) stay well above that window.
 */
export async function reclaimStaleProcessingRows(payload: Payload): Promise<number> {
  const staleMs = notificationProcessingStaleMs()
  const pool = getPgPool()
  const res = await pool.query<{ id: number }>(
    `
    UPDATE notification_outbox
    SET status = 'queued'::enum_notification_outbox_status,
        provider_reference = NULL,
        updated_at = NOW()
    WHERE status = 'processing'::enum_notification_outbox_status
      AND updated_at < NOW() - ($1::numeric * interval '1 millisecond')
    RETURNING id
    `,
    [staleMs],
  )
  const count = res.rowCount ?? 0
  if (count > 0) {
    payload.logger.warn({
      msg: 'notification_outbox_reclaimed_stale_processing',
      count,
      staleMs,
    })
  }
  return count
}

/** M3 — rows enqueued while Resend was unavailable can re-enter the worker queue. */
export async function promoteNotConfiguredWhenProviderReady(payload: Payload): Promise<number> {
  const pool = getPgPool()
  const res = await pool.query<{ id: number }>(
    `
    UPDATE notification_outbox
    SET status = 'queued'::enum_notification_outbox_status,
        updated_at = NOW()
    WHERE status = 'not_configured'::enum_notification_outbox_status
    RETURNING id
    `,
  )
  const count = res.rowCount ?? 0
  if (count > 0) {
    payload.logger.info({
      msg: 'notification_outbox_promoted_not_configured',
      count,
    })
  }
  return count
}