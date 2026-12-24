'use server'

import { withStaffPayload } from '@/academy-os/actions/staff'
import { safeRevalidate } from '@/academy-os/lib/revalidate'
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
import { RegistrationRequestStateError } from '@/services/registration-request-state'

function staffError(err: unknown): never {
  if (err instanceof RegistrationRequestStateError) {
    throw new Error(err.message)
  }
  throw err
}

export async function regTransitionStatus(
  requestId: number,
  toStatus: RegistrationRequestStatus,
  note?: string,
) {
  return withStaffPayload(async ({ payload, user }) => {
    if (toStatus === 'paid' || toStatus === 'completed' || toStatus === 'payment_pending') {
      throw new Error('This status is set by the system.')
    }
    try {
      await transitionRegistrationRequest(payload, requestId, user.id, toStatus, note)
    } catch (e) {
      staffError(e)
    }
    safeRevalidate('/os/registration-requests')
    safeRevalidate(`/os/registration-requests/${requestId}`)
    return { ok: true as const }
  })
}

export async function regSaveInternalNotes(requestId: number, internalNotes: string) {
  return withStaffPayload(async ({ payload, user }) => {
    await updateRegistrationInternalNotes(payload, requestId, user.id, internalNotes)
    safeRevalidate(`/os/registration-requests/${requestId}`)
    return { ok: true as const }
  })
}

export async function regApprove(
  requestId: number,
  input: { finalPriceMinor?: number; currency: DisplayCurrency; agreementDetails?: string },
  locale: OsLocale,
) {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      await approveRegistrationRequest(payload, requestId, user.id, {
        ...input,
        locale: locale === 'en' ? 'en' : 'ar',
      })
    } catch (e) {
      staffError(e)
    }
    safeRevalidate('/os/registration-requests')
    safeRevalidate(`/os/registration-requests/${requestId}`)
    return { ok: true as const }
  })
}

export async function regReject(requestId: number, input: { customerRejectionReason?: string }) {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      await rejectRegistrationRequest(payload, requestId, user.id, input)
    } catch (e) {
      staffError(e)
    }
    safeRevalidate('/os/registration-requests')
    safeRevalidate(`/os/registration-requests/${requestId}`)
    return { ok: true as const }
  })
}

export async function regResendPaymentWhatsApp(requestId: number) {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      await resendRegistrationPaymentWhatsApp(payload, requestId, user.id)
    } catch (e) {
      staffError(e)
    }
    safeRevalidate(`/os/registration-requests/${requestId}`)
    return { ok: true as const }
  })
}

export async function regReissuePaymentLink(requestId: number, locale: OsLocale) {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      await reissueRegistrationPaymentLink(payload, requestId, user.id, locale === 'en' ? 'en' : 'ar')
    } catch (e) {
      staffError(e)
    }
    safeRevalidate(`/os/registration-requests/${requestId}`)
    return { ok: true as const }
  })
}