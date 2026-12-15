import { getPgPool } from '@/lib/pg-pool'
import { notificationProcessingStaleMs } from '@/lib/notification-processing-reclaim'
import { getEnv } from '@/lib/env'

const DEFAULT_RESEND_TIMEOUT_MS = 120_000
const MIN_LEASE_RENEWAL_MS = 5_000

export function resendRequestTimeoutMs(): number {
  const env = getEnv()
  return env.RESEND_REQUEST_TIMEOUT_MS ?? DEFAULT_RESEND_TIMEOUT_MS
}

/** Heartbeat interval — must stay well below NOTIFICATION_PROCESSING_STALE_MS. */
export function notificationLeaseRenewalIntervalMs(): number {
  const env = getEnv()
  if (env.NOTIFICATION_LEASE_RENEWAL_MS) return env.NOTIFICATION_LEASE_RENEWAL_MS
  const stale = notificationProcessingStaleMs()
  return Math.max(MIN_LEASE_RENEWAL_MS, Math.floor(stale / 4))
}

export async function renewNotificationClaimLease(rowId: number, claimToken: string): Promise<boolean> {
  const pool = getPgPool()
  const res = await pool.query<{ id: number }>(
    `
    UPDATE notification_outbox
    SET updated_at = NOW()
    WHERE id = $1
      AND provider_reference = $2
      AND status = 'processing'::enum_notification_outbox_status
    RETURNING id
    `,
    [rowId, claimToken],
  )
  return (res.rowCount ?? 0) > 0
}

/**
 * Keeps processing lease fresh while provider I/O runs (prevents stale reclaim mid-flight).
 * Aborts work if the claim is lost.
 */
export async function withClaimLeaseRenewal<T>(
  rowId: number,
  claimToken: string,
  work: (abort: AbortSignal) => Promise<T>,
): Promise<T> {
  const abortController = new AbortController()
  const intervalMs = notificationLeaseRenewalIntervalMs()

  const timer = setInterval(() => {
    void renewNotificationClaimLease(rowId, claimToken).then((ok) => {
      if (!ok) abortController.abort()
    })
  }, intervalMs)

  try {
    return await work(abortController.signal)
  } finally {
    clearInterval(timer)
  }
}