import type { PoolClient } from 'pg'

import { withPgTransaction } from '@/lib/pg-pool'
import {
  canApplyHypPaymentSettlement,
  isPaymentProofSettled,
  isSettlementComplete,
  isSettlablePaymentAttempt,
  PROCESSING_PAIR,
} from '@/services/commerce-payment-state'

export class PaymentSettlementError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message)
    this.name = 'PaymentSettlementError'
  }
}

export type LockedOrderRow = {
  id: number
  order_reference: string
  payment_status: string
  order_status: string
  fulfillment_status: string
  total_minor: string
  currency: string
  expires_at: Date | null
}

export type LockedPaymentRow = {
  id: number
  order_id: number
  status: string
  verification_status: string
  provider_session_reference: string | null
  provider_transaction_reference: string | null
  amount_minor: string
  currency: string
}

function advisoryLockReturn(client: PoolClient, orderReference: string): Promise<void> {
  return client
    .query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', [
      'hyp-payment-return',
      orderReference,
    ])
    .then(() => undefined)
}

export async function lockOrderByReference(
  client: PoolClient,
  orderReference: string,
): Promise<LockedOrderRow | null> {
  const res = await client.query<LockedOrderRow>(
    `SELECT id, order_reference, payment_status, order_status, fulfillment_status,
            total_minor::text AS total_minor, currency::text AS currency, expires_at
     FROM orders
     WHERE order_reference = $1
     LIMIT 1
     FOR UPDATE`,
    [orderReference],
  )
  return res.rows[0] ?? null
}

export async function lockSettlablePaymentForOrder(
  client: PoolClient,
  orderId: number,
  orderReference: string,
): Promise<LockedPaymentRow | null> {
  const res = await client.query<LockedPaymentRow>(
    `SELECT id, order_id, status::text AS status, verification_status::text AS verification_status,
            provider_session_reference, provider_transaction_reference,
            amount_minor::text AS amount_minor, currency::text AS currency
     FROM payments
     WHERE order_id = $1
       AND provider_session_reference = $2
       AND status = 'initiated'::enum_payments_status
       AND verification_status = 'unverified'::enum_payments_verification_status
     ORDER BY created_at DESC
     LIMIT 1
     FOR UPDATE`,
    [orderId, orderReference],
  )
  return res.rows[0] ?? null
}

export async function lockPaymentByIdForOrder(
  client: PoolClient,
  paymentId: number,
  orderId: number,
): Promise<LockedPaymentRow | null> {
  const res = await client.query<LockedPaymentRow>(
    `SELECT id, order_id, status::text AS status, verification_status::text AS verification_status,
            provider_session_reference, provider_transaction_reference,
            amount_minor::text AS amount_minor, currency::text AS currency
     FROM payments
     WHERE id = $1 AND order_id = $2
     FOR UPDATE`,
    [paymentId, orderId],
  )
  return res.rows[0] ?? null
}

export async function lockPaymentByTransactionId(
  client: PoolClient,
  hypTransactionId: string,
): Promise<LockedPaymentRow | null> {
  const res = await client.query<LockedPaymentRow>(
    `SELECT id, order_id, status::text AS status, verification_status::text AS verification_status,
            provider_session_reference, provider_transaction_reference,
            amount_minor::text AS amount_minor, currency::text AS currency
     FROM payments
     WHERE provider_transaction_reference = $1
     LIMIT 1
     FOR UPDATE`,
    [hypTransactionId],
  )
  return res.rows[0] ?? null
}

export type SettlementApplyResult =
  | { outcome: 'already_complete' }
  | { outcome: 'applied' }
  | { outcome: 'inconsistent'; code: string }

export async function readSettlementCompletion(
  client: PoolClient,
  orderReference: string,
): Promise<SettlementApplyResult | null> {
  await advisoryLockReturn(client, orderReference)
  const order = await lockOrderByReference(client, orderReference)
  if (!order) return null

  const paymentRes = await client.query<LockedPaymentRow>(
    `SELECT id, order_id, status::text AS status, verification_status::text AS verification_status,
            provider_session_reference, provider_transaction_reference,
            amount_minor::text AS amount_minor, currency::text AS currency
     FROM payments
     WHERE order_id = $1
       AND verification_status IN (
         'verified'::enum_payments_verification_status,
         'merchant_verified'::enum_payments_verification_status
       )
     ORDER BY verified_at DESC NULLS LAST, created_at DESC
     LIMIT 1
     FOR UPDATE`,
    [order.id],
  )
  const verified = paymentRes.rows[0]

  if (
    isSettlementComplete({
      orderPaymentStatus: order.payment_status,
      paymentVerificationStatus: verified?.verification_status ?? 'unverified',
    })
  ) {
    return { outcome: 'already_complete' }
  }

  if (
    order.payment_status === 'paid' ||
    (verified?.verification_status && isPaymentProofSettled(verified.verification_status))
  ) {
    return { outcome: 'inconsistent', code: 'SETTLEMENT_INCONSISTENT' }
  }

  return null
}

/** Atomic verified settlement — single DB transaction, both rows or neither. */
export async function applyVerifiedPaymentSettlement(input: {
  orderReference: string
  paymentId: number
  hypTransactionId: string
  amountMinor: number
  currency: string
  now?: Date
}): Promise<SettlementApplyResult> {
  const now = input.now ?? new Date()
  return withPgTransaction(async (client) => {
    await advisoryLockReturn(client, input.orderReference)

    const existingTxn = await lockPaymentByTransactionId(client, input.hypTransactionId)
    if (existingTxn) {
      const order = await lockOrderByReference(client, input.orderReference)
      if (!order) throw new PaymentSettlementError('Order not found', 'ORDER_NOT_FOUND')
      if (existingTxn.order_id !== order.id) {
        throw new PaymentSettlementError('Transaction bound to another order', 'TRANSACTION_ORDER_MISMATCH')
      }
      if (isPaymentProofSettled(existingTxn.verification_status)) {
        if (
          isSettlementComplete({
            orderPaymentStatus: order.payment_status,
            paymentVerificationStatus: existingTxn.verification_status,
          })
        ) {
          return { outcome: 'already_complete' }
        }
        return { outcome: 'inconsistent', code: 'SETTLEMENT_INCONSISTENT' }
      }
    }

    const order = await lockOrderByReference(client, input.orderReference)
    if (!order) throw new PaymentSettlementError('Order not found', 'ORDER_NOT_FOUND')

    if (order.payment_status === 'paid') {
      const pay = await lockPaymentByIdForOrder(client, input.paymentId, order.id)
      if (pay && isPaymentProofSettled(pay.verification_status)) {
        return { outcome: 'already_complete' }
      }
      return { outcome: 'inconsistent', code: 'SETTLEMENT_INCONSISTENT' }
    }

    const payment = await lockPaymentByIdForOrder(client, input.paymentId, order.id)
    if (!payment) {
      throw new PaymentSettlementError('Payment not found for order', 'PAYMENT_NOT_FOUND')
    }

    if (
      !canApplyHypPaymentSettlement({
        orderPaymentStatus: order.payment_status,
        paymentStatus: payment.status,
        paymentVerificationStatus: payment.verification_status,
        providerSessionReference: payment.provider_session_reference,
        providerTransactionReference: payment.provider_transaction_reference,
        orderReference: input.orderReference,
        hypTransactionId: input.hypTransactionId,
      })
    ) {
      throw new PaymentSettlementError('Payment attempt is not settlable', 'STALE_PAYMENT_ATTEMPT')
    }

    if (payment.provider_session_reference !== input.orderReference) {
      throw new PaymentSettlementError('Payment session reference mismatch', 'PAYMENT_SESSION_MISMATCH')
    }

    const orderUpdated = await client.query(
      `UPDATE orders
       SET payment_status = 'paid'::enum_orders_payment_status,
           order_status = 'confirmed'::enum_orders_order_status,
           paid_at = $2,
           fulfillment_status = 'unfulfilled'::enum_orders_fulfillment_status,
           updated_at = now()
       WHERE id = $1
         AND payment_status NOT IN ('paid'::enum_orders_payment_status, 'refunded'::enum_orders_payment_status, 'partially_refunded'::enum_orders_payment_status)`,
      [order.id, now.toISOString()],
    )
    if (orderUpdated.rowCount !== 1) {
      throw new PaymentSettlementError('Order could not be marked paid', 'ORDER_UPDATE_REJECTED')
    }

    const paymentUpdated = await client.query(
      `UPDATE payments
       SET status = 'succeeded'::enum_payments_status,
           verification_status = 'verified'::enum_payments_verification_status,
           verified_at = $2,
           provider_transaction_reference = $3,
           amount_minor = $4,
           currency = $5::enum_payments_currency,
           updated_at = now()
       WHERE id = $6
         AND order_id = $1
         AND (
           (verification_status = 'unverified'::enum_payments_verification_status
            AND status = 'initiated'::enum_payments_status)
           OR (
             verification_status = 'failed'::enum_payments_verification_status
             AND status = 'failed'::enum_payments_status
             AND provider_transaction_reference = $3
           )
         )`,
      [order.id, now.toISOString(), input.hypTransactionId, input.amountMinor, input.currency, payment.id],
    )
    if (paymentUpdated.rowCount !== 1) {
      throw new PaymentSettlementError('Payment could not be verified', 'PAYMENT_UPDATE_REJECTED')
    }

    return { outcome: 'applied' }
  })
}

/** Atomic merchant-portal settlement — not APISign verified. */
export async function applyMerchantVerifiedPaymentSettlement(input: {
  orderReference: string
  paymentId: number
  hypTransactionId: string
  amountMinor: number
  currency: string
  now?: Date
}): Promise<SettlementApplyResult> {
  const now = input.now ?? new Date()
  return withPgTransaction(async (client) => {
    await advisoryLockReturn(client, input.orderReference)

    const existingTxn = await lockPaymentByTransactionId(client, input.hypTransactionId)
    if (existingTxn) {
      const order = await lockOrderByReference(client, input.orderReference)
      if (!order) throw new PaymentSettlementError('Order not found', 'ORDER_NOT_FOUND')
      if (existingTxn.order_id !== order.id) {
        throw new PaymentSettlementError('Transaction bound to another order', 'TRANSACTION_ORDER_MISMATCH')
      }
      if (isPaymentProofSettled(existingTxn.verification_status)) {
        if (
          isSettlementComplete({
            orderPaymentStatus: order.payment_status,
            paymentVerificationStatus: existingTxn.verification_status,
          })
        ) {
          return { outcome: 'already_complete' }
        }
        return { outcome: 'inconsistent', code: 'SETTLEMENT_INCONSISTENT' }
      }
    }

    const order = await lockOrderByReference(client, input.orderReference)
    if (!order) throw new PaymentSettlementError('Order not found', 'ORDER_NOT_FOUND')

    if (order.payment_status === 'paid') {
      const pay = await lockPaymentByIdForOrder(client, input.paymentId, order.id)
      if (pay && isPaymentProofSettled(pay.verification_status)) {
        return { outcome: 'already_complete' }
      }
      return { outcome: 'inconsistent', code: 'SETTLEMENT_INCONSISTENT' }
    }

    const payment = await lockPaymentByIdForOrder(client, input.paymentId, order.id)
    if (!payment) {
      throw new PaymentSettlementError('Payment not found for order', 'PAYMENT_NOT_FOUND')
    }

    if (
      !canApplyHypPaymentSettlement({
        orderPaymentStatus: order.payment_status,
        paymentStatus: payment.status,
        paymentVerificationStatus: payment.verification_status,
        providerSessionReference: payment.provider_session_reference,
        providerTransactionReference: payment.provider_transaction_reference,
        orderReference: input.orderReference,
        hypTransactionId: input.hypTransactionId,
      })
    ) {
      throw new PaymentSettlementError('Payment attempt is not settlable', 'STALE_PAYMENT_ATTEMPT')
    }

    if (payment.provider_session_reference !== input.orderReference) {
      throw new PaymentSettlementError('Payment session reference mismatch', 'PAYMENT_SESSION_MISMATCH')
    }

    const orderUpdated = await client.query(
      `UPDATE orders
       SET payment_status = 'paid'::enum_orders_payment_status,
           order_status = 'confirmed'::enum_orders_order_status,
           paid_at = $2,
           fulfillment_status = 'unfulfilled'::enum_orders_fulfillment_status,
           updated_at = now()
       WHERE id = $1
         AND payment_status NOT IN ('paid'::enum_orders_payment_status, 'refunded'::enum_orders_payment_status, 'partially_refunded'::enum_orders_payment_status)`,
      [order.id, now.toISOString()],
    )
    if (orderUpdated.rowCount !== 1) {
      throw new PaymentSettlementError('Order could not be marked paid', 'ORDER_UPDATE_REJECTED')
    }

    const paymentUpdated = await client.query(
      `UPDATE payments
       SET status = 'succeeded'::enum_payments_status,
           verification_status = 'merchant_verified'::enum_payments_verification_status,
           verified_at = $2,
           provider_transaction_reference = $3,
           amount_minor = $4,
           currency = $5::enum_payments_currency,
           updated_at = now()
       WHERE id = $6
         AND order_id = $1
         AND (
           (verification_status = 'unverified'::enum_payments_verification_status
            AND status = 'initiated'::enum_payments_status)
           OR (
             verification_status = 'failed'::enum_payments_verification_status
             AND status = 'failed'::enum_payments_status
             AND provider_transaction_reference = $3
           )
         )`,
      [order.id, now.toISOString(), input.hypTransactionId, input.amountMinor, input.currency, payment.id],
    )
    if (paymentUpdated.rowCount !== 1) {
      throw new PaymentSettlementError('Payment could not be merchant-verified', 'PAYMENT_UPDATE_REJECTED')
    }

    return { outcome: 'applied' }
  })
}

export async function applyProcessingSettlementPair(input: {
  orderReference: string
  paymentId: number
}): Promise<void> {
  await withPgTransaction(async (client) => {
    await advisoryLockReturn(client, input.orderReference)
    const order = await lockOrderByReference(client, input.orderReference)
    if (!order) throw new PaymentSettlementError('Order not found', 'ORDER_NOT_FOUND')
    if (order.payment_status === 'paid') return

    const payment = await lockPaymentByIdForOrder(client, input.paymentId, order.id)
    if (!payment) return
    if (!isSettlablePaymentAttempt({ status: payment.status, verificationStatus: payment.verification_status })) {
      return
    }

    await client.query(
      `UPDATE orders
       SET payment_status = $2::enum_orders_payment_status, updated_at = now()
       WHERE id = $1 AND payment_status NOT IN ('paid'::enum_orders_payment_status, 'failed'::enum_orders_payment_status)`,
      [order.id, PROCESSING_PAIR.orderPaymentStatus],
    )
    await client.query(
      `UPDATE payments
       SET status = $2::enum_payments_status,
           verification_status = $3::enum_payments_verification_status,
           updated_at = now()
       WHERE id = $1
         AND verification_status NOT IN (
           'verified'::enum_payments_verification_status,
           'merchant_verified'::enum_payments_verification_status
         )`,
      [payment.id, PROCESSING_PAIR.paymentStatus, PROCESSING_PAIR.paymentVerificationStatus],
    )
  })
}

export async function applyDeclinedSettlementPair(input: {
  orderReference: string
  paymentId: number
  hypTransactionId?: string | null
}): Promise<void> {
  await withPgTransaction(async (client) => {
    await advisoryLockReturn(client, input.orderReference)
    const order = await lockOrderByReference(client, input.orderReference)
    if (!order) return
    if (order.payment_status === 'paid') return

    const payment = await lockPaymentByIdForOrder(client, input.paymentId, order.id)
    if (!payment) return
    if (isPaymentProofSettled(payment.verification_status)) return

    await client.query(
      `UPDATE orders
       SET payment_status = 'failed'::enum_orders_payment_status, updated_at = now()
       WHERE id = $1 AND payment_status NOT IN ('paid'::enum_orders_payment_status)`,
      [order.id],
    )
    await client.query(
      `UPDATE payments
       SET status = 'failed'::enum_payments_status,
           verification_status = 'failed'::enum_payments_verification_status,
           provider_transaction_reference = COALESCE($2, provider_transaction_reference),
           updated_at = now()
       WHERE id = $1
         AND verification_status NOT IN (
           'verified'::enum_payments_verification_status,
           'merchant_verified'::enum_payments_verification_status
         )`,
      [payment.id, input.hypTransactionId ?? null],
    )
  })
}

/** Late payment after checkout TTL — retain Hyp txn, do not auto-mark order paid. */
export async function recordExpiredOrderGatewayPayment(input: {
  orderReference: string
  paymentId: number
  hypTransactionId: string
}): Promise<void> {
  await withPgTransaction(async (client) => {
    await advisoryLockReturn(client, input.orderReference)
    const order = await lockOrderByReference(client, input.orderReference)
    if (!order) throw new PaymentSettlementError('Order not found', 'ORDER_NOT_FOUND')
    if (order.payment_status === 'paid') return

    const payment = await lockPaymentByIdForOrder(client, input.paymentId, order.id)
    if (!payment) throw new PaymentSettlementError('Payment not found', 'PAYMENT_NOT_FOUND')

    await client.query(
      `UPDATE orders
       SET payment_status = 'processing'::enum_orders_payment_status, updated_at = now()
       WHERE id = $1 AND payment_status NOT IN ('paid'::enum_orders_payment_status)`,
      [order.id],
    )
    await client.query(
      `UPDATE payments
       SET provider_transaction_reference = $2, updated_at = now()
       WHERE id = $1 AND verification_status <> 'verified'::enum_payments_verification_status`,
      [payment.id, input.hypTransactionId],
    )
  })
}

export async function resolveSettlementSnapshot(
  orderReference: string,
): Promise<{ order: LockedOrderRow; payment: LockedPaymentRow } | null> {
  return withPgTransaction(async (client) => {
    await advisoryLockReturn(client, orderReference)
    const order = await lockOrderByReference(client, orderReference)
    if (!order) return null
    const payment = await lockSettlablePaymentForOrder(client, order.id, orderReference)
    if (!payment) return null
    return { order, payment }
  })
}