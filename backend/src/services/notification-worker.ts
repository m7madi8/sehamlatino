import type { Payload } from 'payload'

import { NOTIFICATION_OUTBOX_COLLECTION } from '@/lib/constants'
import { NOTIFICATION_CLAIM_PREFIX } from '@/lib/notification-outbox-claim'
import { getEnv } from '@/lib/env'
import { getPgPool } from '@/lib/pg-pool'
import {
  promoteNotConfiguredWhenProviderReady,
  reclaimStaleProcessingRows,
} from '@/lib/notification-processing-reclaim'
import { markNotificationFailed, markNotificationFailedForClaim } from '@/lib/notification-outbox-state'
import {
  reconcileCommercePurchaseNotifications,
  reconcilePrivateLessonReceivedNotifications,
  reconcileRegistrationSettlementInvoices,
} from '@/services/notification-reconciliation'
import { processDueGiftWhatsAppRetries } from '@/services/gift-notifications'
import { processDueRegistrationWhatsAppRetries } from '@/services/whatsapp-registration-payment'
import { dispatchQueuedEmail, emailProviderConfigured } from '@/services/transactional-email'

export type WorkerRunSummary = {
  claimed: number
  sent: number
  failed: number
  notConfigured: number
  skipped: number
}

export type ClaimedNotificationRow = {
  id: number
  claimToken: string
}

export async function claimNotificationBatch(
  workerId: string,
  limit: number,
): Promise<ClaimedNotificationRow[]> {
  const pool = getPgPool()
  const workerPrefix = `${NOTIFICATION_CLAIM_PREFIX}${workerId.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64)}:`
  const { rows } = await pool.query<{ id: number; claim_token: string }>(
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
    SET status = 'processing',
        updated_at = NOW(),
        provider_reference = $2 || gen_random_uuid()::text
    FROM picked
    WHERE n.id = picked.id
    RETURNING n.id, n.provider_reference AS claim_token
    `,
    [limit, workerPrefix],
  )
  return rows.map((row) => ({
    id: row.id,
    claimToken: row.claim_token,
  }))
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

  await reclaimStaleProcessingRows(payload)
  if (emailProviderConfigured()) {
    await promoteNotConfiguredWhenProviderReady(payload)
  }

  await reconcilePrivateLessonReceivedNotifications(payload)
  await reconcileCommercePurchaseNotifications(payload)
  await reconcileRegistrationSettlementInvoices(payload)

  const claimed = await claimNotificationBatch(workerId, limit)
  summary.claimed = claimed.length

  for (const row of claimed) {
    try {
      const result = await dispatchQueuedEmail(payload, row.id, { claimToken: row.claimToken })
      if (result.status === 'sent') {
        summary.sent += 1
      } else if (result.status === 'not_configured') {
        summary.notConfigured += 1
      } else if (result.status === 'failed') {
        summary.failed += 1
      } else if (result.status === 'skipped') {
        summary.skipped += 1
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
      await markNotificationFailedForClaim(
        payload,
        row.id,
        row.claimToken,
        reason,
        rowDoc.attemptCount ?? 0,
      )
      summary.failed += 1
    }
  }

  try {
    await processDueGiftWhatsAppRetries(payload)
  } catch (err) {
    payload.logger.error({
      msg: 'gift_whatsapp_retry_worker_failed',
      error: err instanceof Error ? err.message : 'unknown',
    })
  }

  try {
    await processDueRegistrationWhatsAppRetries(payload)
  } catch (err) {
    payload.logger.error({
      msg: 'registration_whatsapp_retry_worker_failed',
      error: err instanceof Error ? err.message : 'unknown',
    })
  }

  return summary
}