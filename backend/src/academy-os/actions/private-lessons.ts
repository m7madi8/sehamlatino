'use server'

import { withStaffPayload } from '@/academy-os/actions/staff'
import { safeRevalidate } from '@/academy-os/lib/revalidate'
import type { DisplayCurrency } from '@/lib/catalog-currency'
import type { PrivateLessonRequestStatus } from '@/lib/private-lesson-constants'
import {
  amendPrivateLessonApprovalSnapshot,
  approvePrivateLessonRequest,
  rejectPrivateLessonRequest,
  transitionPrivateLessonRequest,
  updatePrivateLessonAgreementDraft,
  updatePrivateLessonInternalNotes,
} from '@/services/private-lesson-requests'
import { PrivateLessonRequestStateError } from '@/services/private-lesson-request-state'

function staffError(err: unknown): never {
  if (err instanceof PrivateLessonRequestStateError) {
    throw new Error(err.message)
  }
  throw err
}

export async function plrTransitionStatus(
  requestId: number,
  toStatus: PrivateLessonRequestStatus,
  note?: string,
) {
  return withStaffPayload(async ({ payload, user }) => {
    if (toStatus === 'paid') {
      throw new Error('Paid status cannot be set manually.')
    }
    try {
      await transitionPrivateLessonRequest(payload, requestId, toStatus, user.id, note)
    } catch (e) {
      staffError(e)
    }
    safeRevalidate('/os/private-lessons')
    safeRevalidate('/os/services')
    safeRevalidate(`/os/private-lessons/${requestId}`)
    return { ok: true as const }
  })
}

export async function plrSaveInternalNotes(requestId: number, internalNotes: string) {
  return withStaffPayload(async ({ payload, user }) => {
    await updatePrivateLessonInternalNotes(payload, requestId, user.id, internalNotes)
    safeRevalidate(`/os/private-lessons/${requestId}`)
    return { ok: true as const }
  })
}

export async function plrApprove(
  requestId: number,
  input: { finalPriceMinor: number; currency: DisplayCurrency; agreementDetails?: string },
) {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      await approvePrivateLessonRequest(payload, requestId, user.id, input)
    } catch (e) {
      staffError(e)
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
) {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      await rejectPrivateLessonRequest(payload, requestId, user.id, input)
    } catch (e) {
      staffError(e)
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

export async function plrSaveAgreement(requestId: number, agreementDetails: string) {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      await updatePrivateLessonAgreementDraft(payload, requestId, user.id, agreementDetails)
    } catch (e) {
      staffError(e)
    }
    safeRevalidate(`/os/private-lessons/${requestId}`)
    return { ok: true as const }
  })
}

export async function plrAmendApproval(
  requestId: number,
  input: { finalPriceMinor?: number; currency?: DisplayCurrency; agreementDetails?: string },
) {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      await amendPrivateLessonApprovalSnapshot(payload, requestId, user.id, input)
    } catch (e) {
      staffError(e)
    }
    safeRevalidate('/os/private-lessons')
    safeRevalidate('/os/services')
    safeRevalidate(`/os/private-lessons/${requestId}`)
    return { ok: true as const }
  })
}