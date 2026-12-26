import type { Payload } from 'payload'

import { ORDERS_COLLECTION, PAYMENTS_COLLECTION } from '@/lib/constants'
import { isDisplayCurrency } from '@/lib/catalog-currency'
import { recordSecurityAudit } from '@/services/audit-log'
import { ensureCommerceInvoiceAfterSettlement } from '@/services/commerce-invoice'
import { fulfillCommerceOrderAfterSettlement } from '@/services/commerce-order-fulfillment'
import {
  applyMerchantVerifiedPaymentSettlement,
  PaymentSettlementError,
} from '@/services/commerce-payment-settlement'
import { fulfillRegistrationRequestAfterOrderPaid } from '@/services/registration-fulfillment'
import { getHypPayConfig } from '@/services/hyp/config'
import { loadOrderByReference } from '@/services/commerce-order'

export type MerchantVerifiedHypEvidence = {
  orderReference: string
  hypTransactionId: string
  /** Minor units — must match order total (e.g. 290 for ₪2.90 when stored as minor). */
  portalAmountMinor: number
  portalCurrency: string
  /** ISO instant for portal approval time (document Israel local in audit metadata). */
  portalApprovedAtIso: string
  terminalMasof: string
  auditReason: string
  evidenceSummary: string
}

export type MerchantVerifiedHypSettlementResult =
  | { ok: true; alreadyComplete: boolean; orderReference: string; hypTransactionId: string }
  | { ok: false; code: string; message: string }

function maskTxn(id: string): string {
  if (id.length <= 4) return '****'
  return `${id.slice(0, 3)}***${id.slice(-3)}`
}

function maskMasof(masof: string): string {
  const m = masof.trim()
  if (m.length <= 4) return '****'
  return `${m.slice(0, 3)}***${m.slice(-2)}`
}

/**
 * Staff-only settlement when Hyp APISign VERIFY cannot run (missed success redirect).
 * Never creates a new charge; binds an existing portal txn id to the open payment attempt.
 */
export async function applyMerchantVerifiedHypSettlement(
  payload: Payload,
  input: MerchantVerifiedHypEvidence & { actorAdminId: number },
): Promise<MerchantVerifiedHypSettlementResult> {
  const orderReference = String(input.orderReference || '').trim()
  const hypTransactionId = String(input.hypTransactionId || '').trim()
  const auditReason = String(input.auditReason || '').trim()
  const evidenceSummary = String(input.evidenceSummary || '').trim()

  if (!orderReference || !hypTransactionId) {
    return { ok: false, code: 'MISSING_FIELDS', message: 'Order reference and Hyp transaction id are required.' }
  }
  if (auditReason.length < 12) {
    return {
      ok: false,
      code: 'AUDIT_REASON_TOO_SHORT',
      message: 'Audit reason must explain the portal evidence (at least 12 characters).',
    }
  }
  if (evidenceSummary.length < 8) {
    return {
      ok: false,
      code: 'EVIDENCE_TOO_SHORT',
      message: 'Evidence summary is required (portal date, amount, order match).',
    }
  }
  if (!isDisplayCurrency(input.portalCurrency)) {
    return { ok: false, code: 'INVALID_CURRENCY', message: 'Portal currency is invalid.' }
  }
  if (!Number.isInteger(input.portalAmountMinor) || input.portalAmountMinor < 0) {
    return { ok: false, code: 'INVALID_AMOUNT', message: 'Portal amount must be integer minor units.' }
  }

  const cfg = getHypPayConfig()
  const terminal = String(input.terminalMasof || '').trim()
  if (!terminal || terminal !== cfg.masof) {
    return {
      ok: false,
      code: 'TERMINAL_MISMATCH',
      message: 'Terminal masof does not match configured Hyp terminal.',
    }
  }

  const order = await loadOrderByReference(payload, orderReference)
  if (!order) {
    return { ok: false, code: 'ORDER_NOT_FOUND', message: 'Order not found.' }
  }
  if (order.paymentStatus === 'paid') {
    const pays = await payload.find({
      collection: PAYMENTS_COLLECTION,
      where: {
        and: [
          { order: { equals: order.id } },
          { providerTransactionReference: { equals: hypTransactionId } },
        ],
      },
      limit: 1,
      overrideAccess: true,
    })
    if (pays.docs[0]) {
      return { ok: true, alreadyComplete: true, orderReference, hypTransactionId }
    }
    return { ok: false, code: 'ORDER_ALREADY_PAID', message: 'Order is paid under a different transaction.' }
  }

  const totalMinor = typeof order.totalMinor === 'number' ? order.totalMinor : Number(order.totalMinor)
  if (input.portalAmountMinor !== totalMinor) {
    return {
      ok: false,
      code: 'AMOUNT_MISMATCH',
      message: `Portal amount ${input.portalAmountMinor} does not match order total ${totalMinor}.`,
    }
  }
  if (input.portalCurrency !== order.currency) {
    return { ok: false, code: 'CURRENCY_MISMATCH', message: 'Portal currency does not match order.' }
  }

  const paymentRows = await payload.find({
    collection: PAYMENTS_COLLECTION,
    where: {
      and: [
        { order: { equals: order.id } },
        { providerSessionReference: { equals: orderReference } },
        { status: { equals: 'initiated' } },
        { verificationStatus: { equals: 'unverified' } },
      ],
    },
    sort: '-createdAt',
    limit: 1,
    overrideAccess: true,
  })
  const payment = paymentRows.docs[0]
  if (!payment) {
    return {
      ok: false,
      code: 'PAYMENT_NOT_FOUND',
      message: 'No open Hyp payment attempt for this order.',
    }
  }

  const dupGlobal = await payload.find({
    collection: PAYMENTS_COLLECTION,
    where: { providerTransactionReference: { equals: hypTransactionId } },
    limit: 1,
    overrideAccess: true,
  })
  if (dupGlobal.docs[0] && dupGlobal.docs[0].id !== payment.id) {
    return {
      ok: false,
      code: 'TRANSACTION_REUSED',
      message: 'Hyp transaction id is already bound to another payment.',
    }
  }

  const regId =
    order.registrationRequest != null
      ? typeof order.registrationRequest === 'object'
        ? order.registrationRequest.id
        : order.registrationRequest
      : null

  try {
    const result = await applyMerchantVerifiedPaymentSettlement({
      orderReference,
      paymentId: payment.id,
      hypTransactionId,
      amountMinor: input.portalAmountMinor,
      currency: input.portalCurrency,
    })
    if (result.outcome === 'already_complete') {
      return { ok: true, alreadyComplete: true, orderReference, hypTransactionId }
    }
    if (result.outcome === 'inconsistent') {
      return { ok: false, code: result.code, message: 'Settlement state inconsistent.' }
    }
  } catch (err) {
    if (err instanceof PaymentSettlementError) {
      return { ok: false, code: err.code, message: err.message }
    }
    throw err
  }

  await recordSecurityAudit(payload, 'payment_merchant_verified_settlement', {
    actorType: 'admin',
    actorId: input.actorAdminId,
    subjectType: 'payment',
    subjectId: payment.id,
    metadata: {
      orderReference,
      hypTransactionIdMasked: maskTxn(hypTransactionId),
      portalAmountMinor: input.portalAmountMinor,
      portalCurrency: input.portalCurrency,
      portalApprovedAtIso: input.portalApprovedAtIso,
      terminalMasofMasked: maskMasof(terminal),
      verificationMethod: 'merchant_portal_not_apisign',
      auditReason: auditReason.slice(0, 500),
      evidenceSummary: evidenceSummary.slice(0, 500),
      registrationRequestId: regId ?? null,
    },
  })

  try {
    await fulfillCommerceOrderAfterSettlement(payload, orderReference)
  } catch (err) {
    payload.logger?.error?.({ err, orderReference, msg: 'merchant_verified_commerce_fulfillment_error' })
  }
  try {
    await fulfillRegistrationRequestAfterOrderPaid(payload, orderReference, {
      settlementNote: 'payment_settled_merchant_verified',
    })
  } catch (err) {
    payload.logger?.error?.({ err, orderReference, msg: 'merchant_verified_registration_fulfillment_error' })
  }
  try {
    await ensureCommerceInvoiceAfterSettlement(payload, orderReference, { enqueueEmail: true })
  } catch (err) {
    payload.logger?.error?.({ err, orderReference, msg: 'merchant_verified_invoice_error' })
  }

  return { ok: true, alreadyComplete: false, orderReference, hypTransactionId }
}