import { after } from 'next/server'
import type { Payload } from 'payload'

import {
  confirmHypPaymentReturn,
  type HypReturnConfirmationDeps,
} from '@/services/hyp-return-confirmation'
import {
  claimEvidenceForWorker,
  decryptEvidenceQuery,
  releaseHypReturnEvidenceLease,
  updateEvidenceAfterVerifyAttempt,
} from '@/services/hyp-return-evidence-store'
import { withPgTransaction } from '@/lib/pg-pool'
import { logHypPaymentEvent } from '@/services/hyp/logging'

/**
 * Process one due evidence row immediately (same VERIFY path as the return handler).
 * Cron remains the durable fallback when `after()` does not run.
 */
export async function runHypPaymentRecoveryKick(
  payload: Payload,
  confirmDeps?: HypReturnConfirmationDeps,
): Promise<boolean> {
  const batch = await withPgTransaction(async (client) => claimEvidenceForWorker(client, 1))
  const row = batch[0]
  if (!row) return false

  const raw = decryptEvidenceQuery(row)
  if (!raw) {
    await updateEvidenceAfterVerifyAttempt(row.id, {
      state: 'needs_review',
      lastResultCode: 'DECRYPT_FAILED',
      incrementAttempt: true,
      clearLease: true,
    })
    return true
  }

  try {
    const result = await confirmHypPaymentReturn(payload, raw, confirmDeps ?? {})
    if (result.paid) {
      await updateEvidenceAfterVerifyAttempt(row.id, {
        state: 'resolved',
        lastResultCode: result.code,
        incrementAttempt: false,
        clearLease: true,
      })
    } else {
      await releaseHypReturnEvidenceLease(row.id)
    }
    return true
  } catch (err) {
    await releaseHypReturnEvidenceLease(row.id)
    logHypPaymentEvent('hyp_recovery_kick_failed', {
      evidenceId: row.id,
      message: err instanceof Error ? err.message : 'unknown',
    })
    return false
  }
}

function logKickFailure(payload: Payload, err: unknown): void {
  payload.logger?.error?.({
    msg: 'hyp_payment_recovery_kick_failed',
    error: err instanceof Error ? err.message : 'unknown',
  })
}

/** Schedule a fast VERIFY retry after Hyp redirect when evidence is due. */
export function scheduleHypPaymentRecoveryKick(payload: Payload): void {
  if (process.env.HYP_PAYMENT_RECOVERY_WORKER_ENABLED?.trim().toLowerCase() !== 'true') {
    return
  }
  const task = () => runHypPaymentRecoveryKick(payload).catch((err) => logKickFailure(payload, err))
  try {
    after(task)
  } catch {
    if (process.env.APP_ENV === 'test') {
      return
    }
    void task()
  }
}