import { randomUUID } from 'node:crypto'

import { getPgPool } from '@/lib/pg-pool'

export const NOTIFICATION_CLAIM_PREFIX = 'proc:'

export function buildNotificationClaimToken(workerId: string): string {
  const safeWorker = workerId.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64)
  return `${NOTIFICATION_CLAIM_PREFIX}${safeWorker}:${randomUUID()}`
}

export function isNotificationClaimToken(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.startsWith(NOTIFICATION_CLAIM_PREFIX)
}

type OutboxPatch = {
  status: 'queued' | 'processing' | 'sent' | 'failed' | 'not_configured'
  providerReference?: string | null
  sentAt?: string | null
  attemptCount?: number
  failureReason?: string | null
  nextAttemptAt?: string | null
}

/**
 * Applies an outbox update only while this worker still holds the claim token.
 * Returns false if another worker reclaimed the row or already finalized it.
 */
export async function patchOutboxIfClaimHeld(
  rowId: number,
  claimToken: string,
  patch: OutboxPatch,
): Promise<boolean> {
  const pool = getPgPool()
  const res = await pool.query<{ id: number }>(
    `
    UPDATE notification_outbox
    SET status = $2::enum_notification_outbox_status,
        provider_reference = $3,
        sent_at = $4,
        attempt_count = COALESCE($5, attempt_count),
        failure_reason = $6,
        next_attempt_at = $7,
        updated_at = NOW()
    WHERE id = $1
      AND provider_reference = $8
    RETURNING id
    `,
    [
      rowId,
      patch.status,
      patch.providerReference ?? null,
      patch.sentAt ? new Date(patch.sentAt) : null,
      patch.attemptCount ?? null,
      patch.failureReason ?? null,
      patch.nextAttemptAt ? new Date(patch.nextAttemptAt) : null,
      claimToken,
    ],
  )
  return (res.rowCount ?? 0) > 0
}

/** Manual / non-worker updates must not stomp an in-flight worker claim. */
export async function patchOutboxWithoutActiveClaim(rowId: number, patch: OutboxPatch): Promise<boolean> {
  const pool = getPgPool()
  const res = await pool.query<{ id: number }>(
    `
    UPDATE notification_outbox
    SET status = $2::enum_notification_outbox_status,
        provider_reference = $3,
        sent_at = $4,
        attempt_count = COALESCE($5, attempt_count),
        failure_reason = $6,
        next_attempt_at = $7,
        updated_at = NOW()
    WHERE id = $1
      AND (
        status != 'processing'::enum_notification_outbox_status
        OR provider_reference IS NULL
        OR provider_reference NOT LIKE $8
      )
    RETURNING id
    `,
    [
      rowId,
      patch.status,
      patch.providerReference ?? null,
      patch.sentAt ? new Date(patch.sentAt) : null,
      patch.attemptCount ?? null,
      patch.failureReason ?? null,
      patch.nextAttemptAt ? new Date(patch.nextAttemptAt) : null,
      `${NOTIFICATION_CLAIM_PREFIX}%`,
    ],
  )
  return (res.rowCount ?? 0) > 0
}