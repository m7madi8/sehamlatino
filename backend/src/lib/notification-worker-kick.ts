import { after } from 'next/server'
import type { Payload } from 'payload'

import { getEnv } from '@/lib/env'
import type { WorkerRunSummary } from '@/services/notification-worker'
import { emailProviderConfigured } from '@/services/transactional-email'

/**
 * Process a small outbox batch immediately after enqueue (same durable worker path as cron).
 * Cron remains the fallback when kick does not run (e.g. outside a Next request scope).
 */
export async function runNotificationWorkerKick(payload: Payload): Promise<WorkerRunSummary | null> {
  if (!emailProviderConfigured()) {
    return null
  }
  const env = getEnv()
  const { runNotificationWorker } = await import('@/services/notification-worker')
  return runNotificationWorker(payload, {
    workerId: 'enqueue-kick',
    limit: env.NOTIFICATION_WORKER_BATCH_SIZE,
  })
}

function logKickFailure(payload: Payload, err: unknown): void {
  payload.logger.error({
    msg: 'notification_worker_kick_failed',
    error: err instanceof Error ? err.message : 'unknown',
  })
}

/**
 * Schedule {@link runNotificationWorkerKick} after the current HTTP response (Vercel / Next).
 * No-ops in vitest — tests call {@link runNotificationWorker} explicitly.
 */
export function scheduleNotificationWorkerKick(payload: Payload): void {
  const task = () => runNotificationWorkerKick(payload).catch((err) => logKickFailure(payload, err))

  try {
    after(task)
  } catch {
    if (process.env.APP_ENV === 'test') {
      return
    }
    void task()
  }
}