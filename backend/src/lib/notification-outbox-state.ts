import type { Payload } from 'payload'

import { NOTIFICATION_OUTBOX_COLLECTION } from '@/lib/constants'
import { getEnv } from '@/lib/env'

const BACKOFF_SECONDS = [30, 120, 600, 1800, 3600, 7200, 14400, 28800]

function nextBackoffSeconds(attemptCount: number): number {
  return BACKOFF_SECONDS[Math.min(attemptCount, BACKOFF_SECONDS.length - 1)]
}

export async function markNotificationFailed(
  payload: Payload,
  rowId: number,
  reason: string,
  attemptCount: number,
): Promise<void> {
  const env = getEnv()
  const nextAttempts = attemptCount + 1
  const permanent = nextAttempts >= env.NOTIFICATION_MAX_ATTEMPTS

  await payload.update({
    collection: NOTIFICATION_OUTBOX_COLLECTION,
    id: rowId,
    data: permanent
      ? {
          status: 'failed',
          failureReason: reason.slice(0, 500),
          attemptCount: nextAttempts,
        }
      : {
          status: 'queued',
          failureReason: reason.slice(0, 500),
          attemptCount: nextAttempts,
          nextAttemptAt: new Date(Date.now() + nextBackoffSeconds(nextAttempts) * 1000).toISOString(),
        },
    overrideAccess: true,
  })
}