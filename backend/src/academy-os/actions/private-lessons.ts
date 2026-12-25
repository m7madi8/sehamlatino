'use server'

import { withStaffPayload } from '@/academy-os/actions/staff'
import { safeRevalidate } from '@/academy-os/lib/revalidate'
import { staffActionFailure, type StaffActionResult } from '@/academy-os/lib/staff-action-result'
import type { DisplayCurrency } from '@/lib/catalog-currency'
import { parseStaffIlsMajorToMinor } from '@/lib/registration-order-pricing'
import type { PrivateLessonRequestStatus } from '@/lib/private-lesson-constants'
import {
  amendPrivateLessonApprovalSnapshot,
  approvePrivateLessonRequest,
  deletePrivateLessonRequest,
  rejectPrivateLessonRequest,
  transitionPrivateLessonRequest,
  updatePrivateLessonAgreementDraft,
  updatePrivateLessonInternalNotes,
} from '@/services/private-lesson-requests'

export async function plrTransitionStatus(
  requestId: number,
  toStatus: PrivateLessonRequestStatus,
  note?: string,
): Promise<StaffActionResult> {
  return withStaffPayload(async ({ payload, user }) => {
    if (toStatus === 'paid') {
      return staffActionFailure(new Error('Paid status cannot be set manually.'))
    }
    try {
      await transitionPrivateLessonRequest(payload, requestId, toStatus, user.id, note)
    } catch (e) {
      return staffActionFailure(e)
    }
    safeRevalidate('/os/private-lessons')
    safeRevalidate('/os/services')
    safeRevalidate(`/os/private-lessons/${requestId}`)
    return { ok: true as const }
  })
}

export async function plrSaveInternalNotes(
  requestId: number,
  internalNotes: string,
): Promise<StaffActionResult> {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      await updatePrivateLessonInternalNotes(payload, requestId, user.id, internalNotes)
    } catch (e) {
      return staffActionFailure(e)
    }
    safeRevalidate(`/os/private-lessons/${requestId}`)
    return { ok: true as const }
  })
}

export async function plrApprove(
  requestId: number,
  input: { finalPriceIls: number; currency: DisplayCurrency; agreementDetails?: string },
): Promise<StaffActionResult> {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      await approvePrivateLessonRequest(payload, requestId, user.id, {
        finalPriceMinor: parseStaffIlsMajorToMinor(input.finalPriceIls),
        currency: input.currency,
        agreementDetails: input.agreementDetails,
      })
    } catch (e) {
      return staffActionFailure(e)
    }
    safeRevalidate('/os/private-lessons')
    safeRevalidate('/os/services')
    safeRevalidate(`/os/private-lessons/${requestId}`)
    return { ok: true as const }
  })
}

export async function plrReject(
  requestId: number,
  input: { customerRejectionReason?: string; internalNotesAppend?: string },
): Promise<StaffActionResult> {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      await rejectPrivateLessonRequest(payload, requestId, user.id, input)
    } catch (e) {
      return staffActionFailure(e)
    }
    safeRevalidate('/os/private-lessons')
    safeRevalidate('/os/services')
    safeRevalidate(`/os/private-lessons/${requestId}`)
    return { ok: true as const }
  })
}

export async function plrStartReview(requestId: number) {
  return plrTransitionStatus(requestId, 'under_review')
}

export async function plrMarkContacted(requestId: number) {
  return plrTransitionStatus(requestId, 'contacted')
}

export async function plrSaveAgreement(
  requestId: number,
  agreementDetails: string,
): Promise<StaffActionResult> {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      await updatePrivateLessonAgreementDraft(payload, requestId, user.id, agreementDetails)
    } catch (e) {
      return staffActionFailure(e)
    }
    safeRevalidate(`/os/private-lessons/${requestId}`)
    return { ok: true as const }
  })
}

export async function plrAmendApproval(
  requestId: number,
  input: { finalPriceIls?: number; currency?: DisplayCurrency; agreementDetails?: string },
): Promise<StaffActionResult> {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      await amendPrivateLessonApprovalSnapshot(payload, requestId, user.id, {
        finalPriceMinor:
          input.finalPriceIls != null ? parseStaffIlsMajorToMinor(input.finalPriceIls) : undefined,
        currency: input.currency,
        agreementDetails: input.agreementDetails,
      })
    } catch (e) {
      return staffActionFailure(e)
    }
    safeRevalidate('/os/private-lessons')
    safeRevalidate('/os/services')
    safeRevalidate(`/os/private-lessons/${requestId}`)
    return { ok: true as const }
  })
}

export async function plrDelete(requestId: number): Promise<StaffActionResult> {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      await deletePrivateLessonRequest(payload, requestId, user.id)
    } catch (e) {
      return staffActionFailure(e)
    }
    safeRevalidate('/os/private-lessons')
    safeRevalidate('/os/services')
    return { ok: true as const }
  })
}
