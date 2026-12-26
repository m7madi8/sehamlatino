'use server'

import { staffActionFailure, type StaffActionResult } from '@/academy-os/lib/staff-action-result'
import { withStaffPayload } from '@/academy-os/actions/staff'
import { safeRevalidate } from '@/academy-os/lib/revalidate'
import { isAdminOrOwner } from '@/auth/admin-roles'
import { recordSecurityAudit } from '@/services/audit-log'
import { confirmHypPaymentReturn } from '@/services/hyp-return-confirmation'
import {
  decryptEvidenceQuery,
  loadHypReturnEvidenceById,
  updateEvidenceAfterVerifyAttempt,
} from '@/services/hyp-return-evidence-store'

/**
 * Staff-only: replay VERIFY from stored redirect evidence (never merchant_verified).
 */
export async function staffRetryHypReturnEvidenceVerify(
  evidenceId: number,
  auditReason: string,
): Promise<StaffActionResult> {
  return withStaffPayload(async ({ payload, user }) => {
    if (!isAdminOrOwner(user)) {
      return staffActionFailure(new Error('Only admins can retry Hyp VERIFY from stored evidence.'))
    }
    const reason = auditReason.trim()
    if (reason.length < 8) {
      return staffActionFailure(new Error('Audit reason must be at least 8 characters.'))
    }

    const row = await loadHypReturnEvidenceById(evidenceId)
    if (!row) {
      return staffActionFailure(new Error('Return evidence not found.'))
    }
    if (row.state === 'resolved' || row.state === 'rejected') {
      return staffActionFailure(new Error('This evidence row is already closed.'))
    }

    const raw = decryptEvidenceQuery(row)
    if (!raw) {
      return staffActionFailure(new Error('Could not decrypt stored redirect evidence.'))
    }

    await recordSecurityAudit(payload, 'payment_state_changed', {
      actorType: 'admin',
      actorId: user.id,
      subjectType: 'order',
      subjectId: row.order_id ?? row.order_reference,
      metadata: {
        action: 'hyp_retry_verify',
        evidenceId,
        orderReference: row.order_reference,
        auditReason: reason,
      },
    })

    const result = await confirmHypPaymentReturn(payload, raw)
    if (result.paid) {
      await updateEvidenceAfterVerifyAttempt(evidenceId, {
        state: 'resolved',
        lastResultCode: result.code,
        incrementAttempt: false,
        clearLease: true,
      })
      safeRevalidate('/os/orders')
      return { ok: true as const }
    }
    if (result.pending) {
      return {
        ok: false as const,
        error: `VERIFY still pending (${result.code}). Order left in processing; check staff review queue.`,
      }
    }
    return staffActionFailure(new Error(`Retry VERIFY did not settle: ${result.code}`))
  })
}