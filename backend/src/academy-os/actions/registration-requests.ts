'use server'

import { withStaffPayload } from '@/academy-os/actions/staff'
import { safeRevalidate } from '@/academy-os/lib/revalidate'
import { staffActionFailure, type StaffActionResult } from '@/academy-os/lib/staff-action-result'
import type { DisplayCurrency } from '@/lib/catalog-currency'
import type { RegistrationRequestStatus } from '@/lib/registration-constants'
import type { OsLocale } from '@/academy-os/i18n/messages'
import {
  approveRegistrationRequest,
  rejectRegistrationRequest,
  reissueRegistrationPaymentLink,
  resendRegistrationPaymentWhatsApp,
  transitionRegistrationRequest,
  updateRegistrationInternalNotes,
} from '@/services/registration-requests'

export async function regTransitionStatus(
  requestId: number,
  toStatus: RegistrationRequestStatus,
  note?: string,
): Promise<StaffActionResult> {
  return withStaffPayload(async ({ payload, user }) => {
    if (toStatus === 'paid' || toStatus === 'completed' || toStatus === 'payment_pending') {
      return staffActionFailure(new Error('This status is set by the system.'))
    }
    try {
      await transitionRegistrationRequest(payload, requestId, user.id, toStatus, note)
    } catch (e) {
      return staffActionFailure(e)
    }
    safeRevalidate('/os/registration-requests')
    safeRevalidate(`/os/registration-requests/${requestId}`)
    return { ok: true as const }
  })
}

export async function regSaveInternalNotes(
  requestId: number,
  internalNotes: string,
): Promise<StaffActionResult> {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      await updateRegistrationInternalNotes(payload, requestId, user.id, internalNotes)
    } catch (e) {
      return staffActionFailure(e)
    }
    safeRevalidate(`/os/registration-requests/${requestId}`)
    return { ok: true as const }
  })
}

export async function regApprove(
  requestId: number,
  input: { finalPriceMinor?: number; currency: DisplayCurrency; agreementDetails?: string },
  locale: OsLocale,
): Promise<StaffActionResult> {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      await approveRegistrationRequest(payload, requestId, user.id, {
        ...input,
        locale: locale === 'en' ? 'en' : 'ar',
      })
    } catch (e) {
      return staffActionFailure(e)
    }
    safeRevalidate('/os/registration-requests')
    safeRevalidate(`/os/registration-requests/${requestId}`)
    return { ok: true as const }
  })
}

export async function regReject(
  requestId: number,
  input: { customerRejectionReason?: string },
): Promise<StaffActionResult> {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      await rejectRegistrationRequest(payload, requestId, user.id, input)
    } catch (e) {
      return staffActionFailure(e)
    }
    safeRevalidate('/os/registration-requests')
    safeRevalidate(`/os/registration-requests/${requestId}`)
    return { ok: true as const }
  })
}

export async function regResendPaymentWhatsApp(requestId: number): Promise<StaffActionResult> {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      await resendRegistrationPaymentWhatsApp(payload, requestId, user.id)
    } catch (e) {
      return staffActionFailure(e)
    }
    safeRevalidate(`/os/registration-requests/${requestId}`)
    return { ok: true as const }
  })
}

export async function regReissuePaymentLink(
  requestId: number,
  locale: OsLocale,
): Promise<StaffActionResult> {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      await reissueRegistrationPaymentLink(payload, requestId, user.id, locale === 'en' ? 'en' : 'ar')
    } catch (e) {
      return staffActionFailure(e)
    }
    safeRevalidate(`/os/registration-requests/${requestId}`)
    return { ok: true as const }
  })
}
