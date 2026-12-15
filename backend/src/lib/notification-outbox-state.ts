import type { Payload } from 'payload'

import { NOTIFICATION_OUTBOX_COLLECTION } from '@/lib/constants'
import { getEnv } from '@/lib/env'
import { patchOutboxIfClaimHeld, patchOutboxWithoutActiveClaim } from '@/lib/notification-outbox-claim'

const BACKOFF_SECONDS = [30, 120, 600, 1800, 3600, 7200, 14400, 28800]

function nextBackoffSeconds(attemptCount: number): number {
  return BACKOFF_SECONDS[Math.min(attemptCount, BACKOFF_SECONDS.length - 1)]
}

export async function markNotificationFailed(
  payload: Payload,
  rowId: number,
  reason: string,
  attemptCount: number,
  options?: { permanent?: boolean },
): Promise<void> {
  const env = getEnv()
  const nextAttempts = attemptCount + 1
  const permanent = options?.permanent === true || nextAttempts >= env.NOTIFICATION_MAX_ATTEMPTS

  const patch = permanent
    ? {
        status: 'failed' as const,
        providerReference: null,
        failureReason: reason.slice(0, 500),
        attemptCount: nextAttempts,
        nextAttemptAt: null,
      }
    : {
        status: 'queued' as const,
        providerReference: null,
        failureReason: reason.slice(0, 500),
        attemptCount: nextAttempts,
        nextAttemptAt: new Date(Date.now() + nextBackoffSeconds(nextAttempts) * 1000).toISOString(),
      }

  const applied = await patchOutboxWithoutActiveClaim(rowId, patch)
  if (applied) return

  await payload.update({
    collection: NOTIFICATION_OUTBOX_COLLECTION,
    id: rowId,
    data: permanent
      ? {
          status: 'failed',
          failureReason: reason.slice(0, 500),
          attemptCount: nextAttempts,
          providerReference: null,
        }
      : {
          status: 'queued',
          failureReason: reason.slice(0, 500),
          attemptCount: nextAttempts,
          nextAttemptAt: patch.nextAttemptAt,
          providerReference: null,
        },
    overrideAccess: true,
  })
}

export async function markNotificationFailedForClaim(
  payload: Payload,
  rowId: number,
  claimToken: string,
  reason: string,
  attemptCount: number,
  options?: { permanent?: boolean },
): Promise<void> {
  const env = getEnv()
  const nextAttempts = attemptCount + 1
  const permanent = options?.permanent === true || nextAttempts >= env.NOTIFICATION_MAX_ATTEMPTS
  const trimmed = reason.slice(0, 500)

  const patch = permanent
    ? {
        status: 'failed' as const,
        providerReference: null,
        failureReason: trimmed,
        attemptCount: nextAttempts,
        nextAttemptAt: null,
      }
    : {
        status: 'queued' as const,
        providerReference: null,
        failureReason: trimmed,
        attemptCount: nextAttempts,
        nextAttemptAt: new Date(Date.now() + nextBackoffSeconds(nextAttempts) * 1000).toISOString(),
      }

  const applied = await patchOutboxIfClaimHeld(rowId, claimToken, patch)
  if (!applied) {
    payload.logger.warn({
      msg: 'notification_fail_skipped_claim_lost',
      rowId,
    })
  }
}