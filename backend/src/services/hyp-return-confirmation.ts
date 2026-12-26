import type { Payload } from 'payload'

import type { DisplayCurrency } from '@/lib/catalog-currency'
import { PAYMENTS_COLLECTION } from '@/lib/constants'
import { withPgTransaction } from '@/lib/pg-pool'
import {
  applyDeclinedSettlementPair,
  applyProcessingSettlementPair,
  applyVerifiedPaymentSettlement,
  lockPaymentByTransactionId,
  readSettlementCompletion,
  recordExpiredOrderGatewayPayment,
  PaymentSettlementError,
} from '@/services/commerce-payment-settlement'
import {
  HypError,
  hypAmountMatchesMinor,
  parseRedirectParamsPreservingOrder,
  resolveHypRedirectDisplayCurrency,
  resolveHypRedirectOrderReference,
  verifyHypRedirect,
  type HypFetchFn,
  type HypVerifyResult,
} from '@/services/hyp'
import { recordSecurityAudit } from '@/services/audit-log'
import { fulfillCommerceOrderAfterSettlement } from '@/services/commerce-order-fulfillment'
import { fulfillRegistrationRequestAfterOrderPaid } from '@/services/registration-fulfillment'
import { assertRegistrationOrderPaymentIntegrity } from '@/lib/registration-order-pricing'
import { loadOrderByReference, orderDisplayCurrency } from '@/services/commerce-order'
import { RegistrationPaymentError } from '@/services/registration-payment'
import { findHypPaymentAttemptForSettlement } from '@/services/hyp-payment-attempt'
import {
  saveOrReuseHypReturnEvidence,
  scheduleNextAttemptMs,
  updateEvidenceAfterVerifyAttempt,
} from '@/services/hyp-return-evidence-store'
import { logHypPaymentEvent } from '@/services/hyp/logging'
import { isSettlementComplete, orderExpired } from '@/services/commerce-payment-state'
import { isPublicOrderReference } from '@/lib/hyp-return-routing'
import type { Payment } from '@/payload-types'

export type HypReturnConfirmationCode =
  | 'MISSING_QUERY'
  | 'MISSING_ORDER'
  | 'ORDER_NOT_FOUND'
  | 'ORDER_REFERENCE_MISMATCH'
  | 'ALREADY_PAID'
  | 'MISSING_TRANSACTION_ID'
  | 'TRANSACTION_ORDER_MISMATCH'
  | 'TRANSACTION_REUSED'
  | 'AMOUNT_MISMATCH'
  | 'INVALID_AMOUNT'
  | 'CURRENCY_MISMATCH'
  | 'HYP_DECLINED'
  | 'HYP_VERIFY_UNAVAILABLE'
  | 'HYP_VERIFY_INVALID'
  | 'PAYMENT_NOT_FOUND'
  | 'STALE_PAYMENT_ATTEMPT'
  | 'PAYMENT_SESSION_MISMATCH'
  | 'SETTLEMENT_INCONSISTENT'
  | 'ORDER_EXPIRED_PAYMENT_RECEIVED'
  | 'REGISTRATION_ORDER_PRICING_BLOCKED'
  | 'HYP_VERIFY_NEEDS_REVIEW'
  | 'DUPLICATE_CHARGE'
  | 'HYP_CONFIGURATION_ERROR'

export type HypReturnConfirmationResult = {
  ok: boolean
  paid: boolean
  pending: boolean
  declined: boolean
  invalid: boolean
  code: HypReturnConfirmationCode | string
  orderReference: string | null
  hypTransactionId: string | null
  alreadyConfirmed?: boolean
}

export type HypReturnConfirmationDeps = {
  verifyHypRedirect?: (rawQuery: string, fetchFn?: HypFetchFn) => Promise<HypVerifyResult>
  hypFetch?: HypFetchFn
  /** When false, skips post-settlement fulfillment (tests only). */
  runFulfillment?: boolean
}

type ConfirmationDeps = HypReturnConfirmationDeps

async function runPostSettlementFulfillment(
  payload: Payload,
  orderReference: string,
  deps: ConfirmationDeps,
): Promise<void> {
  if (deps.runFulfillment === false) return
  try {
    await fulfillCommerceOrderAfterSettlement(payload, orderReference)
  } catch (err) {
    payload.logger?.error?.({
      err,
      orderReference,
      msg: 'post_settlement_fulfillment_error',
    })
  }
  try {
    await fulfillRegistrationRequestAfterOrderPaid(payload, orderReference)
  } catch (err) {
    payload.logger?.error?.({
      err,
      orderReference,
      msg: 'registration_post_settlement_error',
    })
  }
  try {
    const { scheduleNotificationWorkerKick } = await import('@/lib/notification-worker-kick')
    scheduleNotificationWorkerKick(payload)
  } catch {
    /* cron remains fallback */
  }
}

async function findBoundPaymentAttempt(
  payload: Payload,
  orderId: number,
  orderReference: string,
  hypTransactionId?: string | null,
): Promise<Payment | null> {
  return findHypPaymentAttemptForSettlement(payload, orderId, orderReference, hypTransactionId)
}

function mismatch(code: HypReturnConfirmationCode, orderReference: string | null): HypReturnConfirmationResult {
  return {
    ok: false,
    paid: false,
    pending: false,
    declined: false,
    invalid: true,
    code,
    orderReference,
    hypTransactionId: null,
  }
}

const HYP_REDIRECT_CURRENCY_KEYS = ['Currency', 'currency', 'CUR', 'Coin'] as const

function redirectHasCurrencyField(redirectParams: Record<string, string>): boolean {
  for (const key of HYP_REDIRECT_CURRENCY_KEYS) {
    const raw = redirectParams[key]
    if (raw != null && String(raw).trim() !== '') return true
  }
  return false
}

/** M2 — when Hyp omits currency fields, trust VERIFY + order currency from SIGN; otherwise field must map and match. */
function redirectCurrency(
  redirectParams: Record<string, string>,
  orderCurrency: DisplayCurrency,
): DisplayCurrency | null {
  if (!redirectHasCurrencyField(redirectParams)) {
    return orderCurrency
  }
  const resolved = resolveHypRedirectDisplayCurrency(redirectParams)
  if (!resolved || resolved !== orderCurrency) return null
  return orderCurrency
}

function validateRedirectAmount(
  redirectAmount: string | undefined,
  totalMinor: number,
): { ok: true } | { ok: false; code: 'AMOUNT_MISMATCH' | 'INVALID_AMOUNT' } {
  try {
    if (!hypAmountMatchesMinor(redirectAmount ?? '', totalMinor)) {
      return { ok: false, code: 'AMOUNT_MISMATCH' }
    }
    return { ok: true }
  } catch (err) {
    if (err instanceof HypError) {
      return { ok: false, code: 'INVALID_AMOUNT' }
    }
    throw err
  }
}

async function evaluateCompletionState(
  orderReference: string,
): Promise<HypReturnConfirmationResult | null> {
  const state = await withPgTransaction(async (client) => readSettlementCompletion(client, orderReference))
  if (!state) return null
  if (state.outcome === 'already_complete') {
    return {
      ok: true,
      paid: true,
      pending: false,
      declined: false,
      invalid: false,
      code: 'ALREADY_PAID',
      orderReference,
      hypTransactionId: null,
      alreadyConfirmed: true,
    }
  }
  if (state.outcome === 'inconsistent') {
    return {
      ok: false,
      paid: false,
      pending: true,
      declined: false,
      invalid: false,
      code: 'SETTLEMENT_INCONSISTENT',
      orderReference,
      hypTransactionId: null,
    }
  }
  return null
}

/**
 * Server-side Hyp return handling (VERIFY authoritative — never browser CCode alone).
 * Does not call fulfillment or enrollment.
 */
export async function confirmHypPaymentReturn(
  payload: Payload,
  rawRedirectQuery: string,
  deps: ConfirmationDeps = {},
): Promise<HypReturnConfirmationResult> {
  const verifyFn = deps.verifyHypRedirect ?? verifyHypRedirect
  const trimmed = String(rawRedirectQuery || '').replace(/^\?/, '')
  if (!trimmed) {
    return mismatch('MISSING_QUERY', null)
  }

  const { map: redirectParams, raw } = parseRedirectParamsPreservingOrder(trimmed)
  const hypTransactionId = String(redirectParams.Id || '').trim() || null
  const resolvedRef = resolveHypRedirectOrderReference(redirectParams)
  if (!resolvedRef.ok) {
    if (resolvedRef.code === 'ORDER_REFERENCE_MISMATCH' && hypTransactionId) {
      const orderParam = String(redirectParams.Order || '').trim()
      const fild1 = String(redirectParams.Fild1 || '').trim()
      const candidate = isPublicOrderReference(fild1)
        ? fild1
        : isPublicOrderReference(orderParam)
          ? orderParam
          : null
      if (candidate) {
        const stuckOrder = await loadOrderByReference(payload, candidate)
        if (stuckOrder) {
          const stuckPayment = await findBoundPaymentAttempt(
            payload,
            stuckOrder.id,
            candidate,
            hypTransactionId,
          )
          if (stuckPayment) {
            await applyProcessingSettlementPair({
              orderReference: candidate,
              paymentId: stuckPayment.id,
            })
          }
        }
      }
    }
    return mismatch(resolvedRef.code, null)
  }
  const orderReference = resolvedRef.orderReference

  const earlyCompletion = await evaluateCompletionState(orderReference)
  if (earlyCompletion) {
    if (earlyCompletion.paid) {
      await runPostSettlementFulfillment(payload, orderReference, deps)
    }
    return earlyCompletion
  }

  const order = await loadOrderByReference(payload, orderReference)
  if (!order) {
    return mismatch('ORDER_NOT_FOUND', orderReference)
  }

  const orderCurrency = orderDisplayCurrency(order)

  let evidenceId: number | null = null
  let evidenceAttemptCount = 0
  try {
    const evidenceSave = await saveOrReuseHypReturnEvidence({
      orderReference,
      orderId: order.id,
      claimedHypTransactionId: hypTransactionId,
      rawQuery: raw,
    })
    if (evidenceSave.ok) {
      evidenceId = evidenceSave.row.id
      evidenceAttemptCount = evidenceSave.row.attempt_count
    } else {
      logHypPaymentEvent('hyp_evidence_save_alert', {
        orderReference,
        code: evidenceSave.code,
      })
    }
  } catch {
    logHypPaymentEvent('hyp_evidence_save_alert', { orderReference, code: 'EXCEPTION' })
  }

  if (hypTransactionId) {
    const txnConflict = await withPgTransaction(async (client) => {
      const txnPayment = await lockPaymentByTransactionId(client, hypTransactionId)
      if (!txnPayment) return null
      if (txnPayment.order_id !== order.id) {
        return mismatch('TRANSACTION_ORDER_MISMATCH', orderReference)
      }
      if (
        txnPayment.verification_status === 'verified' ||
        txnPayment.verification_status === 'merchant_verified'
      ) {
        const completion = await readSettlementCompletion(client, orderReference)
        if (completion?.outcome === 'already_complete') {
          return {
            ok: true,
            paid: true,
            pending: false,
            declined: false,
            invalid: false,
            code: 'ALREADY_PAID',
            orderReference,
            hypTransactionId,
            alreadyConfirmed: true,
          } satisfies HypReturnConfirmationResult
        }
        return {
          ok: false,
          paid: false,
          pending: true,
          declined: false,
          invalid: false,
          code: 'SETTLEMENT_INCONSISTENT',
          orderReference,
          hypTransactionId,
        } satisfies HypReturnConfirmationResult
      }
      return null
    })
    if (txnConflict) return txnConflict
  }

  const payment = await findBoundPaymentAttempt(
    payload,
    order.id,
    orderReference,
    hypTransactionId,
  )

  if (!payment) {
    if (order.paymentStatus === 'paid') {
      const inconsistent = await evaluateCompletionState(orderReference)
      if (inconsistent) return inconsistent
      return {
        ok: false,
        paid: false,
        pending: true,
        declined: false,
        invalid: false,
        code: 'SETTLEMENT_INCONSISTENT',
        orderReference,
        hypTransactionId,
      }
    }
    return mismatch('STALE_PAYMENT_ATTEMPT', orderReference)
  }

  const verify = await verifyFn(raw, deps.hypFetch)

  if (verify.outcome !== 'paid' || !verify.verified) {
    const ccode = verify.ccode ?? 'unknown'
    if (evidenceId != null) {
      let state: 'retrying' | 'needs_review' = 'retrying'
      if (verify.outcome === 'needs_review' || verify.outcome === 'configuration_error') {
        state = 'needs_review'
      }
      const delay =
        verify.outcome === 'retryable' ? scheduleNextAttemptMs(evidenceAttemptCount) : null
      const nextAt = delay != null ? new Date(Date.now() + delay) : null
      await updateEvidenceAfterVerifyAttempt(evidenceId, {
        state,
        lastResultCode: ccode,
        incrementAttempt: true,
        nextAttemptAt: nextAt,
        clearLease: true,
      })
    }

    if (verify.outcome === 'needs_review') {
      await applyProcessingSettlementPair({ orderReference, paymentId: payment.id })
      return {
        ok: false,
        paid: false,
        pending: true,
        declined: false,
        invalid: false,
        code: 'HYP_VERIFY_NEEDS_REVIEW',
        orderReference,
        hypTransactionId,
      }
    }
    if (verify.outcome === 'configuration_error') {
      logHypPaymentEvent('hyp_verify_configuration_error', { orderReference, ccode })
      await applyProcessingSettlementPair({ orderReference, paymentId: payment.id })
      return {
        ok: false,
        paid: false,
        pending: true,
        declined: false,
        invalid: false,
        code: 'HYP_CONFIGURATION_ERROR',
        orderReference,
        hypTransactionId,
      }
    }
    await applyProcessingSettlementPair({ orderReference, paymentId: payment.id })
    return {
      ok: false,
      paid: false,
      pending: true,
      declined: false,
      invalid: false,
      code: 'HYP_VERIFY_UNAVAILABLE',
      orderReference,
      hypTransactionId,
    }
  }

  if (evidenceId != null) {
    await updateEvidenceAfterVerifyAttempt(evidenceId, {
      state: 'verified',
      lastResultCode: verify.ccode ?? '0',
      incrementAttempt: true,
      clearLease: true,
    })
  }

  if (order.paymentStatus === 'paid' && hypTransactionId) {
    const boundTxn = await payload.find({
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
    if (!boundTxn.docs[0]) {
      logHypPaymentEvent('hyp_duplicate_charge', { orderReference })
      await recordSecurityAudit(payload, 'payment_state_changed', {
        actorType: 'system',
        subjectType: 'order',
        subjectId: order.id,
        metadata: {
          orderReference,
          reason: 'DUPLICATE_CHARGE',
          hypTransactionIdMasked:
            hypTransactionId.length > 6
              ? `${hypTransactionId.slice(0, 3)}***${hypTransactionId.slice(-3)}`
              : '****',
        },
      })
      const completion = await evaluateCompletionState(orderReference)
      if (completion?.paid) return completion
      return {
        ok: false,
        paid: true,
        pending: true,
        declined: false,
        invalid: false,
        code: 'DUPLICATE_CHARGE',
        orderReference,
        hypTransactionId,
      }
    }
  }

  if (!hypTransactionId) {
    await applyProcessingSettlementPair({ orderReference, paymentId: payment.id })
    return {
      ok: false,
      paid: false,
      pending: true,
      declined: false,
      invalid: false,
      code: 'MISSING_TRANSACTION_ID',
      orderReference,
      hypTransactionId: null,
    }
  }

  const amountCheck = validateRedirectAmount(redirectParams.Amount, order.totalMinor)
  if (!amountCheck.ok) {
    if (evidenceId != null) {
      await updateEvidenceAfterVerifyAttempt(evidenceId, {
        state: 'needs_review',
        lastResultCode: amountCheck.code,
        incrementAttempt: false,
        clearLease: true,
      })
    }
    await applyProcessingSettlementPair({ orderReference, paymentId: payment.id })
    return {
      ok: false,
      paid: false,
      pending: true,
      declined: false,
      invalid: false,
      code: amountCheck.code,
      orderReference,
      hypTransactionId,
    }
  }

  const matchedCurrency = redirectCurrency(redirectParams, orderCurrency)
  if (!matchedCurrency) {
    if (evidenceId != null) {
      await updateEvidenceAfterVerifyAttempt(evidenceId, {
        state: 'needs_review',
        lastResultCode: 'CURRENCY_MISMATCH',
        incrementAttempt: false,
        clearLease: true,
      })
    }
    await applyProcessingSettlementPair({ orderReference, paymentId: payment.id })
    return {
      ok: false,
      paid: false,
      pending: true,
      declined: false,
      invalid: false,
      code: 'CURRENCY_MISMATCH',
      orderReference,
      hypTransactionId,
    }
  }

  if (orderExpired(order.expiresAt)) {
    await recordExpiredOrderGatewayPayment({
      orderReference,
      paymentId: payment.id,
      hypTransactionId,
    })
    return {
      ok: false,
      paid: false,
      pending: true,
      declined: false,
      invalid: false,
      code: 'ORDER_EXPIRED_PAYMENT_RECEIVED',
      orderReference,
      hypTransactionId,
    }
  }

  try {
    await assertRegistrationOrderPaymentIntegrity(payload, order)
  } catch (err) {
    if (err instanceof RegistrationPaymentError) {
      await applyDeclinedSettlementPair({
        orderReference,
        paymentId: payment.id,
        hypTransactionId,
      })
      return {
        ok: false,
        paid: false,
        pending: false,
        declined: true,
        invalid: false,
        code: 'REGISTRATION_ORDER_PRICING_BLOCKED',
        orderReference,
        hypTransactionId,
      }
    }
    throw err
  }

  try {
    const result = await applyVerifiedPaymentSettlement({
      orderReference,
      paymentId: payment.id,
      hypTransactionId,
      amountMinor: order.totalMinor,
      currency: order.currency ?? orderCurrency,
    })
    if (result.outcome === 'already_complete') {
      await runPostSettlementFulfillment(payload, orderReference, deps)
      return {
        ok: true,
        paid: true,
        pending: false,
        declined: false,
        invalid: false,
        code: 'ALREADY_PAID',
        orderReference,
        hypTransactionId,
        alreadyConfirmed: true,
      }
    }
    if (result.outcome === 'inconsistent') {
      return {
        ok: false,
        paid: false,
        pending: true,
        declined: false,
        invalid: false,
        code: 'SETTLEMENT_INCONSISTENT',
        orderReference,
        hypTransactionId,
      }
    }
    if (result.outcome === 'applied') {
      await recordSecurityAudit(payload, 'payment_verified', {
        actorType: 'system',
        subjectType: 'payment',
        subjectId: payment.id,
        metadata: { orderReference, hypTransactionId, provider: 'hyp' },
      })
    }
  } catch (err) {
    if (err instanceof PaymentSettlementError) {
      if (
        err.code === 'TRANSACTION_ORDER_MISMATCH' ||
        err.code === 'STALE_PAYMENT_ATTEMPT' ||
        err.code === 'PAYMENT_SESSION_MISMATCH'
      ) {
        return mismatch(err.code as HypReturnConfirmationCode, orderReference)
      }
      if (err.code === 'PAYMENT_UPDATE_REJECTED' || err.code === 'ORDER_UPDATE_REJECTED') {
        const retry = await evaluateCompletionState(orderReference)
        if (retry?.paid) return retry
        return {
          ok: false,
          paid: false,
          pending: true,
          declined: false,
          invalid: false,
          code: 'SETTLEMENT_INCONSISTENT',
          orderReference,
          hypTransactionId,
        }
      }
    }
    throw err
  }

  const after = await evaluateCompletionState(orderReference)
  if (!after?.paid) {
    return {
      ok: false,
      paid: false,
      pending: true,
      declined: false,
      invalid: false,
      code: 'SETTLEMENT_INCONSISTENT',
      orderReference,
      hypTransactionId,
    }
  }

  await runPostSettlementFulfillment(payload, orderReference, deps)

  return {
    ok: true,
    paid: true,
    pending: false,
    declined: false,
    invalid: false,
    code: 'PAID_CONFIRMED',
    orderReference,
    hypTransactionId,
  }
}
