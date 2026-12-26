import type { Payload } from 'payload'

import { ORDERS_COLLECTION } from '@/lib/constants'
import { withPgTransaction } from '@/lib/pg-pool'
import {
  confirmHypPaymentReturn,
  type HypReturnConfirmationDeps,
} from '@/services/hyp-return-confirmation'
import {
  ensureRegistrationOrderPostPaymentArtifacts,
  retryCommerceOrderFulfillment,
} from '@/services/commerce-order-fulfillment'
import { fulfillRegistrationRequestAfterOrderPaid } from '@/services/registration-fulfillment'
import {
  claimEvidenceForWorker,
  decryptEvidenceQuery,
  purgeResolvedHypReturnEvidenceOlderThan,
  releaseHypReturnEvidenceLease,
  updateEvidenceAfterVerifyAttempt,
} from '@/services/hyp-return-evidence-store'
import { logHypPaymentEvent } from '@/services/hyp/logging'

export type HypRecoveryWorkerSummary = {
  evidenceProcessed: number
  evidenceSettled: number
  evidenceStillPending: number
  fulfillmentReplayed: number
  purged: number
}

function workerEnabled(): boolean {
  const flag = process.env.HYP_PAYMENT_RECOVERY_WORKER_ENABLED?.trim().toLowerCase()
  return flag === 'true' || flag === '1'
}

export type HypPaymentRecoveryWorkerOptions = {
  /** Test / ops injection for VERIFY (production omits). */
  confirmDeps?: HypReturnConfirmationDeps
  /** Runs worker logic even when HYP_PAYMENT_RECOVERY_WORKER_ENABLED is off (tests only). */
  forceEnabled?: boolean
}

async function processClaimedEvidenceRow(
  payload: Payload,
  row: Awaited<ReturnType<typeof claimEvidenceForWorker>>[number],
  confirmDeps: HypReturnConfirmationDeps | undefined,
  summary: HypRecoveryWorkerSummary,
): Promise<void> {
  summary.evidenceProcessed += 1
  const raw = decryptEvidenceQuery(row)
  if (!raw) {
    await updateEvidenceAfterVerifyAttempt(row.id, {
      state: 'needs_review',
      lastResultCode: 'DECRYPT_FAILED',
      incrementAttempt: true,
      clearLease: true,
    })
    return
  }

  try {
    const result = await confirmHypPaymentReturn(payload, raw, confirmDeps ?? {})
    if (result.paid) {
      summary.evidenceSettled += 1
      await updateEvidenceAfterVerifyAttempt(row.id, {
        state: 'resolved',
        lastResultCode: result.code,
        incrementAttempt: false,
        clearLease: true,
      })
    } else {
      if (result.pending) summary.evidenceStillPending += 1
      await releaseHypReturnEvidenceLease(row.id)
    }
  } catch (err) {
    await releaseHypReturnEvidenceLease(row.id)
    payload.logger?.error?.({ err, evidenceId: row.id, msg: 'recovery_verify_error' })
  }
}

export async function runHypPaymentRecoveryWorker(
  payload: Payload,
  options?: HypPaymentRecoveryWorkerOptions,
): Promise<HypRecoveryWorkerSummary> {
  const summary: HypRecoveryWorkerSummary = {
    evidenceProcessed: 0,
    evidenceSettled: 0,
    evidenceStillPending: 0,
    fulfillmentReplayed: 0,
    purged: 0,
  }

  if (!workerEnabled() && !options?.forceEnabled) {
    return summary
  }

  const batch = await withPgTransaction(async (client) => claimEvidenceForWorker(client, 8))
  for (const row of batch) {
    await processClaimedEvidenceRow(payload, row, options?.confirmDeps, summary)
  }

  const paidUnfulfilled = await payload.find({
    collection: ORDERS_COLLECTION,
    where: {
      and: [
        { paymentStatus: { equals: 'paid' } },
        { fulfillmentStatus: { equals: 'unfulfilled' } },
      ],
    },
    limit: 20,
    overrideAccess: true,
  })
  for (const order of paidUnfulfilled.docs) {
    if (!order.orderReference) continue
    try {
      const commerce = await retryCommerceOrderFulfillment(payload, order.orderReference)
      if (commerce.outcome === 'fulfilled' || commerce.outcome === 'already_fulfilled') {
        summary.fulfillmentReplayed += 1
      }
      await fulfillRegistrationRequestAfterOrderPaid(payload, order.orderReference)
    } catch (err) {
      payload.logger?.error?.({ err, orderReference: order.orderReference, msg: 'recovery_fulfillment_error' })
    }
  }

  const paidRegistrationFulfilled = await payload.find({
    collection: ORDERS_COLLECTION,
    where: {
      and: [
        { paymentStatus: { equals: 'paid' } },
        { fulfillmentStatus: { equals: 'fulfilled' } },
        { registrationRequest: { exists: true } },
      ],
    },
    limit: 15,
    overrideAccess: true,
  })
  for (const order of paidRegistrationFulfilled.docs) {
    if (!order.orderReference) continue
    try {
      const result = await ensureRegistrationOrderPostPaymentArtifacts(payload, order.orderReference)
      if (result.repaired) summary.fulfillmentReplayed += 1
      await fulfillRegistrationRequestAfterOrderPaid(payload, order.orderReference)
    } catch (err) {
      payload.logger?.error?.({
        err,
        orderReference: order.orderReference,
        msg: 'recovery_registration_artifacts_error',
      })
    }
  }

  try {
    summary.purged = await purgeResolvedHypReturnEvidenceOlderThan(30)
  } catch (err) {
    logHypPaymentEvent('hyp_evidence_purge_failed', {
      message: err instanceof Error ? err.message : 'unknown',
    })
  }

  return summary
}