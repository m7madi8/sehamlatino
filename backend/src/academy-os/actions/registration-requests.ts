'use server'

import { withStaffPayload } from '@/academy-os/actions/staff'
import { safeRevalidate } from '@/academy-os/lib/revalidate'
import { staffActionFailure, type StaffActionResult } from '@/academy-os/lib/staff-action-result'
import type { DisplayCurrency } from '@/lib/catalog-currency'
import type { RegistrationRequestStatus } from '@/lib/registration-constants'
import type { OsLocale } from '@/academy-os/i18n/messages'
import {
  approveRegistrationRequest,
  deleteRegistrationRequest,
  rejectRegistrationRequest,
  reissueRegistrationPaymentLink,
  resendRegistrationPaymentEmail,
  transitionRegistrationRequest,
  updateRegistrationInternalNotes,
} from '@/services/registration-requests'
import { ORDERS_COLLECTION, REGISTRATION_REQUESTS_COLLECTION } from '@/lib/constants'
import { applyMerchantVerifiedHypSettlement } from '@/services/merchant-verified-hyp-settlement'
import { getHypPayConfig } from '@/services/hyp/config'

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
  input: { finalPriceIls?: number; currency: DisplayCurrency; agreementDetails?: string },
  locale: OsLocale,
): Promise<StaffActionResult> {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      await approveRegistrationRequest(payload, requestId, user.id, {
        finalPriceIls: input.finalPriceIls,
        currency: input.currency,
        agreementDetails: input.agreementDetails,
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

export async function regResendPaymentEmail(
  requestId: number,
  locale: OsLocale,
): Promise<StaffActionResult> {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      await resendRegistrationPaymentEmail(payload, requestId, user.id, locale === 'en' ? 'en' : 'ar')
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

export async function regMerchantVerifyHypPayment(
  requestId: number,
  input: {
    hypTransactionId: string
    portalApprovedAtIso: string
    auditReason: string
    evidenceSummary: string
  },
): Promise<StaffActionResult> {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      const reg = await payload.findByID({
        collection: REGISTRATION_REQUESTS_COLLECTION,
        id: requestId,
        depth: 0,
        overrideAccess: true,
      })
      if (reg.status !== 'payment_pending') {
        return staffActionFailure(new Error('Merchant verify applies only while payment is pending.'))
      }
      const orders = await payload.find({
        collection: ORDERS_COLLECTION,
        where: { registrationRequest: { equals: requestId } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
      const order = orders.docs[0]
      if (!order?.orderReference) {
        return staffActionFailure(new Error('No linked order for this registration.'))
      }
      const totalMinor = typeof order.totalMinor === 'number' ? order.totalMinor : Number(order.totalMinor)
      const cfg = getHypPayConfig()
      const result = await applyMerchantVerifiedHypSettlement(payload, {
        orderReference: order.orderReference,
        hypTransactionId: input.hypTransactionId.trim(),
        portalAmountMinor: totalMinor,
        portalCurrency: String(order.currency),
        portalApprovedAtIso: input.portalApprovedAtIso.trim(),
        terminalMasof: cfg.masof,
        auditReason: input.auditReason.trim(),
        evidenceSummary: input.evidenceSummary.trim(),
        actorAdminId: user.id,
      })
      if (!result.ok) {
        return staffActionFailure(new Error(`${result.code}: ${result.message}`))
      }
    } catch (e) {
      return staffActionFailure(e)
    }
    safeRevalidate('/os/registration-requests')
    safeRevalidate(`/os/registration-requests/${requestId}`)
    return { ok: true as const }
  })
}

export async function regDelete(requestId: number): Promise<StaffActionResult> {
  return withStaffPayload(async ({ payload, user }) => {
    try {
      await deleteRegistrationRequest(payload, requestId, user.id)
    } catch (e) {
      return staffActionFailure(e)
    }
    safeRevalidate('/os/registration-requests')
    return { ok: true as const }
  })
}
