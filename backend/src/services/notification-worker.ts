import type { Payload } from 'payload'

import { NOTIFICATION_OUTBOX_COLLECTION } from '@/lib/constants'
import { getEnv } from '@/lib/env'
import { getPgPool } from '@/lib/pg-pool'
import { markNotificationFailed } from '@/lib/notification-outbox-state'
import { dispatchQueuedEmail } from '@/services/transactional-email'

export type WorkerRunSummary = {
  claimed: number
  sent: number
  failed: number
  notConfigured: number
  skipped: number
}

type ClaimedRow = {
  id: number
}

export async function claimNotificationBatch(workerId: string, limit: number): Promise<ClaimedRow[]> {
  const pool = getPgPool()
  const { rows } = await pool.query<ClaimedRow>(
    `
    WITH picked AS (
      SELECT id
      FROM notification_outbox
      WHERE status = 'queued'
        AND (next_attempt_at IS NULL OR next_attempt_at <= NOW())
      ORDER BY created_at ASC
      FOR UPDATE SKIP LOCKED
      LIMIT $1
    )
    UPDATE notification_outbox AS n
    SET status = 'processing', updated_at = NOW()
    FROM picked
    WHERE n.id = picked.id
    RETURNING n.id
    `,
    [limit],
  )
  void workerId
  return rows
}

export async function runNotificationWorker(
  payload: Payload,
  options?: { workerId?: string; limit?: number },
): Promise<WorkerRunSummary> {
  const env = getEnv()
  const workerId = options?.workerId ?? `worker-${process.pid}`
  const limit = options?.limit ?? env.NOTIFICATION_WORKER_BATCH_SIZE

  const summary: WorkerRunSummary = {
    claimed: 0,
    sent: 0,
    failed: 0,
    notConfigured: 0,
    skipped: 0,
  }

  const claimed = await claimNotificationBatch(workerId, limit)
  summary.claimed = claimed.length

  for (const row of claimed) {
    try {
      const result = await dispatchQueuedEmail(payload, row.id)
      if (result.status === 'sent') {
        summary.sent += 1
      } else if (result.status === 'not_configured') {
        summary.notConfigured += 1
      } else if (result.status === 'failed') {
        summary.failed += 1
      } else {
        summary.skipped += 1
      }
    } catch (err) {
      const rowDoc = await payload.findByID({
        collection: NOTIFICATION_OUTBOX_COLLECTION,
        id: row.id,
        overrideAccess: true,
      })
      const reason = err instanceof Error ? err.message : 'dispatch_error'
      await markNotificationFailed(payload, row.id, reason, rowDoc.attemptCount ?? 0)
      summary.failed += 1
    }
  }

  return summary
}