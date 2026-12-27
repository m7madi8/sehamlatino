import type { PoolClient } from 'pg'
import type { Payload } from 'payload'

import { computeExpiresAtUTC } from '@/lib/access-policy-snapshot'
import type { AccessDurationPolicy } from '@/lib/catalog-access-duration'
import { isDisplayCurrency } from '@/lib/catalog-currency'
import { ORDERS_COLLECTION } from '@/lib/constants'
import { GIFT_FULFILLMENT_MODES } from '@/lib/gift-constants'
import { withPgTransaction } from '@/lib/pg-pool'
import { isSettlementComplete, orderExpired } from '@/services/commerce-payment-state'
import { ensureCommercePurchaseEmails } from '@/services/commerce-order-notifications'
import { ensureCommerceInvoiceAfterSettlement } from '@/services/commerce-invoice'
import { recordSecurityAudit } from '@/services/audit-log'
import {
  isEnrollmentUniqueViolation,
  prepareEnrollmentGrantSlot,
} from '@/services/enrollment-integrity'
import type { GiftOrderSnapshot } from '@/services/gift-checkout'
import { issueGiftVoucherAfterPayment, type IssueGiftVoucherParams } from '@/services/gift-issuance'
import { afterGiftPaid } from '@/services/gift-notifications'

export type CommerceFulfillmentSkipReason =
  | 'not_settled'
  | 'checkout_session_expired_unpaid'
  | 'unsupported_product'
  | 'no_course_line'
  | 'no_gift_line'
  | 'already_enrolled_other_source'

export type CommerceFulfillmentResult =
  | { outcome: 'fulfilled'; enrollmentId: number; orderId: number }
  /** Gift orders never create an enrollment for the purchaser — a voucher is issued instead. */
  | { outcome: 'gift_issued'; orderId: number; voucherId: number; issuedNow: boolean }
  | { outcome: 'already_fulfilled'; enrollmentId: number | null; orderId: number }
  | { outcome: 'skipped'; reason: CommerceFulfillmentSkipReason; orderId: number }
  | { outcome: 'failed'; orderId: number; message: string }

export function purchaseEnrollmentSourceReference(orderReference: string): string {
  return `purchase:order:${orderReference}`
}

type LockedOrderRow = {
  id: number
  student_id: number | null
  order_reference: string
  payment_status: string
  fulfillment_status: string
  expires_at: Date | null
  course_id: number | null
  product_type: string | null
  access_kind: string | null
  access_value: number | null
  course_slug: string | null
  snapshotted_at: Date | null
  gift_product_id: number | null
  order_currency: string | null
  total_minor: string | number | null
  customer_snapshot: unknown
}

type VerifiedPaymentRow = {
  id: number
  verification_status: string
  verified_at: Date | null
}

async function lockOrderForFulfillment(
  client: PoolClient,
  orderReference: string,
): Promise<LockedOrderRow | null> {
  const res = await client.query<LockedOrderRow>(
    `SELECT o.id,
            o.student_id,
            o.order_reference,
            o.payment_status,
            o.fulfillment_status,
            o.expires_at,
            oi.course_id,
            oi.product_type::text AS product_type,
            oi.access_policy_snapshot_kind::text AS access_kind,
            oi.access_policy_snapshot_value AS access_value,
            oi.access_policy_snapshot_course_slug AS course_slug,
            oi.access_policy_snapshot_snapshotted_at AS snapshotted_at,
            oi.gift_product_id,
            o.currency::text AS order_currency,
            o.total_minor,
            o.customer_snapshot
     FROM orders o
     LEFT JOIN orders_items oi ON oi._parent_id = o.id
     WHERE o.order_reference = $1
     ORDER BY oi._order ASC
     LIMIT 1
     FOR UPDATE OF o`,
    [orderReference],
  )
  return res.rows[0] ?? null
}

async function lockVerifiedPayment(
  client: PoolClient,
  orderId: number,
): Promise<VerifiedPaymentRow | null> {
  const res = await client.query<VerifiedPaymentRow>(
    `SELECT id, verification_status::text AS verification_status, verified_at
     FROM payments
     WHERE order_id = $1
       AND verification_status IN (
         'verified'::enum_payments_verification_status,
         'merchant_verified'::enum_payments_verification_status
       )
     ORDER BY verified_at DESC NULLS LAST, created_at DESC
     LIMIT 1
     FOR UPDATE`,
    [orderId],
  )
  return res.rows[0] ?? null
}

function assertSettlement(order: LockedOrderRow, payment: VerifiedPaymentRow | null): boolean {
  return isSettlementComplete({
    orderPaymentStatus: order.payment_status,
    paymentVerificationStatus: payment?.verification_status ?? 'unverified',
  })
}

async function markOrderFulfillment(
  client: PoolClient,
  orderId: number,
  status: 'fulfilled' | 'failed' | 'pending',
  now: Date,
): Promise<void> {
  await client.query(
    `UPDATE orders
     SET fulfillment_status = $2::enum_orders_fulfillment_status,
         fulfilled_at = CASE WHEN $2::text = 'fulfilled' THEN $3::timestamptz ELSE fulfilled_at END,
         updated_at = now()
     WHERE id = $1`,
    [orderId, status, now.toISOString()],
  )
}

function planGiftIssuance(order: LockedOrderRow, now: Date): IssueGiftVoucherParams | null {
  if (order.gift_product_id == null) return null
  const snapshot = order.customer_snapshot as { gift?: Partial<GiftOrderSnapshot> } | null
  const gift = snapshot?.gift
  if (!gift || !gift.recipientName || !gift.senderName || !gift.senderEmail) return null
  const channel = gift.deliveryChannel
  if (channel === 'email') {
    if (!gift.recipientEmail) return null
  } else if (!gift.recipientWhatsappE164) {
    return null
  }
  if (!order.order_currency || !isDisplayCurrency(order.order_currency)) return null
  const amountMinor = Number(order.total_minor)
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) return null
  const mode = GIFT_FULFILLMENT_MODES.find((m) => m === gift.fulfillmentMode)
  if (!mode) return null

  return {
    orderId: order.id,
    orderReference: order.order_reference,
    giftProductId: order.gift_product_id,
    purchaserStudentId: order.student_id,
    recipientName: gift.recipientName,
    recipientWhatsappE164: gift.recipientWhatsappE164 || '',
    recipientEmail: gift.recipientEmail ?? null,
    senderName: gift.senderName,
    senderEmail: gift.senderEmail,
    message: gift.message ?? null,
    currency: order.order_currency,
    amountMinor,
    fulfillmentMode: mode,
    now,
  }
}

/**
 * Gift path (outside the lock transaction): issue voucher → mark order fulfilled → notify.
 * The order stays `pending` fulfillment until the voucher exists, so a crash is repairable by retry
 * (issuance is idempotent per order). No enrollment is ever created for the purchaser.
 */
async function completeGiftFulfillment(
  payload: Payload,
  orderReference: string,
  plan: IssueGiftVoucherParams,
  now: Date,
): Promise<CommerceFulfillmentResult> {
  const issued = await issueGiftVoucherAfterPayment(payload, plan)

  const transitioned = await withPgTransaction(async (client) => {
    const res = await client.query(
      `UPDATE orders
       SET fulfillment_status = 'fulfilled'::enum_orders_fulfillment_status,
           fulfilled_at = $2::timestamptz,
           updated_at = now()
       WHERE id = $1 AND fulfillment_status <> 'fulfilled'::enum_orders_fulfillment_status`,
      [plan.orderId, now.toISOString()],
    )
    return (res.rowCount ?? 0) > 0
  })

  if (transitioned) {
    await recordSecurityAudit(payload, 'fulfillment_completed', {
      actorType: 'system',
      subjectType: 'order',
      subjectId: plan.orderId,
      metadata: { orderReference, voucherId: issued.voucherId, source: 'gift_purchase' },
    })
  }

  await runGiftPostFulfillment(payload, orderReference, issued.voucherId)

  return {
    outcome: 'gift_issued',
    orderId: plan.orderId,
    voucherId: issued.voucherId,
    issuedNow: issued.created,
  }
}

/** Notifications + invoice for gift orders. Every step is isolated and idempotent. */
async function runGiftPostFulfillment(
  payload: Payload,
  orderReference: string,
  voucherId: number,
): Promise<void> {
  try {
    await afterGiftPaid(payload, { orderReference, voucherId })
  } catch (err) {
    payload.logger.error({
      msg: 'gift_after_paid_failed',
      orderReference,
      error: err instanceof Error ? err.message : 'unknown',
    })
  }
  try {
    await ensureCommerceInvoiceAfterSettlement(payload, orderReference)
  } catch (err) {
    payload.logger.error({
      msg: 'commerce_invoice_issue_failed',
      orderReference,
      error: err instanceof Error ? err.message : 'unknown',
    })
  }
}

/**
 * Grant course access after verified payment settlement.
 * Runs outside payment settlement — failure here does not revert payment state.
 */
export async function fulfillCommerceOrderAfterSettlement(
  payload: Payload,
  orderReference: string,
  now = new Date(),
): Promise<CommerceFulfillmentResult> {
  const sourceRef = purchaseEnrollmentSourceReference(orderReference)

  try {
    const tx = await withPgTransaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', [
        'commerce-fulfillment',
        orderReference,
      ])

      const order = await lockOrderForFulfillment(client, orderReference)
      if (!order) {
        throw new Error(`Order not found: ${orderReference}`)
      }

      if (order.fulfillment_status === 'fulfilled' && order.product_type === 'gift_product') {
        const voucher = await client.query<{ id: number }>(
          `SELECT id FROM gift_vouchers WHERE related_order_id = $1 LIMIT 1`,
          [order.id],
        )
        if (voucher.rows[0]) {
          return {
            outcome: 'gift_issued' as const,
            orderId: order.id,
            voucherId: voucher.rows[0].id,
            issuedNow: false,
          }
        }
        // Fulfilled without a voucher is inconsistent — fall through and repair via idempotent issuance.
      } else if (order.fulfillment_status === 'fulfilled') {
        const existing = await client.query<{ id: number }>(
          `SELECT id FROM enrollments WHERE source_reference = $1 LIMIT 1`,
          [sourceRef],
        )
        return {
          outcome: 'already_fulfilled' as const,
          enrollmentId: existing.rows[0]?.id ?? null,
          orderId: order.id,
        }
      }

      const payment = await lockVerifiedPayment(client, order.id)
      if (!assertSettlement(order, payment)) {
        if (
          order.payment_status !== 'paid' &&
          orderExpired(order.expires_at, now)
        ) {
          return {
            outcome: 'skipped' as const,
            reason: 'checkout_session_expired_unpaid' as const,
            orderId: order.id,
          }
        }
        return { outcome: 'skipped' as const, reason: 'not_settled' as const, orderId: order.id }
      }
      if (!payment?.verified_at) {
        return { outcome: 'skipped' as const, reason: 'not_settled' as const, orderId: order.id }
      }

      if (order.product_type === 'gift_product') {
        const plan = planGiftIssuance(order, now)
        if (!plan) {
          await markOrderFulfillment(client, order.id, 'failed', now)
          return {
            outcome: 'skipped' as const,
            reason: 'no_gift_line' as const,
            orderId: order.id,
          }
        }
        await markOrderFulfillment(client, order.id, 'pending', now)
        return { outcome: 'gift_pending' as const, orderId: order.id, plan }
      }

      if (
        order.product_type === 'private_lesson' ||
        order.product_type === 'studio_service' ||
        order.product_type === 'self_development'
      ) {
        await markOrderFulfillment(client, order.id, 'fulfilled', now)
        return {
          outcome: 'skipped' as const,
          reason: 'unsupported_product' as const,
          orderId: order.id,
        }
      }

      let studentId = order.student_id
      if (order.product_type === 'online_course' && studentId == null && order.customer_snapshot) {
        const snap = order.customer_snapshot as { email?: string }
        const email = snap?.email?.trim().toLowerCase()
        if (email) {
          const found = await client.query<{ id: number }>(
            `SELECT id FROM students WHERE lower(email) = $1 LIMIT 1`,
            [email],
          )
          studentId = found.rows[0]?.id ?? null
          if (studentId != null) {
            await client.query(`UPDATE orders SET student_id = $1, updated_at = now() WHERE id = $2`, [
              studentId,
              order.id,
            ])
          }
        }
      }

      if (order.product_type !== 'online_course' || !order.course_id || studentId == null) {
        await markOrderFulfillment(client, order.id, 'failed', now)
        return {
          outcome: 'skipped' as const,
          reason: 'no_course_line' as const,
          orderId: order.id,
        }
      }

      await markOrderFulfillment(client, order.id, 'pending', now)

      const existingByRef = await client.query<{ id: number }>(
        `SELECT id FROM enrollments WHERE source_reference = $1 LIMIT 1`,
        [sourceRef],
      )
      if (existingByRef.rows[0]) {
        await markOrderFulfillment(client, order.id, 'fulfilled', now)
        return {
          outcome: 'already_fulfilled' as const,
          enrollmentId: existingByRef.rows[0].id,
          orderId: order.id,
        }
      }

      const { blockingId } = await prepareEnrollmentGrantSlot(client, studentId, order.course_id, now)
      if (blockingId != null) {
        await markOrderFulfillment(client, order.id, 'fulfilled', now)
        return {
          outcome: 'skipped' as const,
          reason: 'already_enrolled_other_source' as const,
          orderId: order.id,
        }
      }

      // Paid Hyp course purchases receive 12 calendar months from the persisted,
      // verified payment time. Fulfillment retries reuse the same payment row and
      // source reference, so neither the start nor expiry can slide forward.
      const policy: AccessDurationPolicy = { kind: 'calendar_months', value: 12 }
      const startsAt = payment.verified_at
      const expiresAt = computeExpiresAtUTC(startsAt, policy)

      let insert
      try {
        insert = await client.query<{ id: number }>(
          `INSERT INTO enrollments (
            student_id,
            course_id,
            status,
            source,
            source_reference,
            starts_at,
            expires_at,
            granted_at,
            access_policy_snapshot_kind,
            access_policy_snapshot_value,
            access_policy_snapshot_course_id,
            access_policy_snapshot_course_slug,
            access_policy_snapshot_snapshotted_at,
            updated_at,
            created_at
          ) VALUES (
            $1, $2, 'active', 'purchase', $3, $4, $5, $4,
            $6::enum_enrollments_access_policy_snapshot_kind,
            $7, $8, $9, COALESCE($10::timestamptz, $4), now(), now()
          )
          ON CONFLICT (source_reference) DO NOTHING
          RETURNING id`,
          [
            studentId,
            order.course_id,
            sourceRef,
            startsAt.toISOString(),
            expiresAt?.toISOString() ?? null,
            policy.kind,
            policy.value ?? null,
            order.course_id,
            order.course_slug,
            order.snapshotted_at?.toISOString() ?? null,
          ],
        )
      } catch (err) {
        if (isEnrollmentUniqueViolation(err)) {
          await markOrderFulfillment(client, order.id, 'fulfilled', now)
          const row = await client.query<{ id: number }>(
            `SELECT id FROM enrollments WHERE source_reference = $1`,
            [sourceRef],
          )
          return {
            outcome: 'already_fulfilled' as const,
            enrollmentId: row.rows[0]?.id ?? blockingId,
            orderId: order.id,
          }
        }
        throw err
      }

      let enrollmentId: number
      if ((insert.rowCount ?? 0) === 0) {
        const row = await client.query<{ id: number }>(
          `SELECT id FROM enrollments WHERE source_reference = $1`,
          [sourceRef],
        )
        enrollmentId = row.rows[0]!.id
      } else {
        enrollmentId = insert.rows[0]!.id
      }

      await markOrderFulfillment(client, order.id, 'fulfilled', now)
      return {
        outcome: 'fulfilled' as const,
        enrollmentId,
        orderId: order.id,
      }
    })

    if (tx.outcome === 'gift_pending') {
      return await completeGiftFulfillment(payload, orderReference, tx.plan, now)
    }

    if (tx.outcome === 'gift_issued') {
      // Replay (payment return retry / ops): re-run idempotent notifications for pending deliveries.
      await runGiftPostFulfillment(payload, orderReference, tx.voucherId)
      return tx
    }

    if (tx.outcome === 'fulfilled') {
      await recordSecurityAudit(payload, 'fulfillment_completed', {
        actorType: 'system',
        subjectType: 'order',
        subjectId: tx.orderId,
        metadata: {
          orderReference,
          enrollmentId: tx.enrollmentId,
          source: 'purchase',
        },
      })
    }

    if (tx.outcome === 'fulfilled' || tx.outcome === 'already_fulfilled') {
      const accessGranted =
        tx.outcome === 'fulfilled' || (tx.outcome === 'already_fulfilled' && tx.enrollmentId != null)
      await notifySettledCoursePurchase(payload, orderReference, accessGranted)
    } else if (
      tx.outcome === 'skipped' &&
      (tx.reason === 'already_enrolled_other_source' || tx.reason === 'unsupported_product')
    ) {
      await notifySettledCoursePurchase(payload, orderReference, false)
    }

    return tx
  } catch (err) {
    const message = err instanceof Error ? err.message : 'fulfillment_failed'
    try {
      await withPgTransaction(async (client) => {
        const order = await lockOrderForFulfillment(client, orderReference)
        if (order && order.fulfillment_status !== 'fulfilled') {
          await markOrderFulfillment(client, order.id, 'failed', now)
        }
      })
    } catch {
      /* best effort */
    }
    try {
      await notifySettledCoursePurchase(payload, orderReference, false)
    } catch {
      /* receipt must not mask the fulfillment failure */
    }
    const orderId = await resolveOrderId(payload, orderReference)
    return { outcome: 'failed', orderId: orderId ?? 0, message }
  }
}

async function orderLinkedToRegistration(payload: Payload, orderReference: string): Promise<boolean> {
  const rows = await payload.find({
    collection: ORDERS_COLLECTION,
    where: { orderReference: { equals: orderReference } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const order = rows.docs[0]
  if (!order) return false
  const reg = order.registrationRequest
  return reg != null
}

/** Registration orders: payment confirmation = invoice_email + PDF only. Legacy course: receipt + optional access email. */
async function notifySettledCoursePurchase(
  payload: Payload,
  orderReference: string,
  accessGranted: boolean,
): Promise<void> {
  const registrationOrder = await orderLinkedToRegistration(payload, orderReference)
  try {
    if (registrationOrder) {
      await ensureCommerceInvoiceAfterSettlement(payload, orderReference, { enqueueEmail: true })
      return
    }
    await ensureCommerceInvoiceAfterSettlement(payload, orderReference, { enqueueEmail: false })
  } catch (err) {
    payload.logger.error({
      msg: 'commerce_invoice_issue_failed',
      orderReference,
      error: err instanceof Error ? err.message : 'unknown',
    })
  }
  if (registrationOrder) return

  try {
    await ensureCommercePurchaseEmails(payload, orderReference, undefined, { accessGranted })
  } catch (err) {
    payload.logger.error({
      msg: 'commerce_purchase_email_enqueue_failed',
      orderReference,
      error: err instanceof Error ? err.message : 'unknown',
    })
  }
}

async function resolveOrderId(payload: Payload, orderReference: string): Promise<number | null> {
  const rows = await payload.find({
    collection: ORDERS_COLLECTION,
    where: { orderReference: { equals: orderReference } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  return rows.docs[0]?.id ?? null
}

/** Safe replay for paid orders (return retry, ops). */
export async function retryCommerceOrderFulfillment(
  payload: Payload,
  orderReference: string,
): Promise<CommerceFulfillmentResult> {
  return fulfillCommerceOrderAfterSettlement(payload, orderReference)
}

/**
 * Idempotent invoice + registration confirmation email for settled registration orders.
 * Does not change payment state or re-charge.
 */
export async function ensureRegistrationOrderPostPaymentArtifacts(
  payload: Payload,
  orderReference: string,
): Promise<{ repaired: boolean; reason?: string }> {
  const linked = await orderLinkedToRegistration(payload, orderReference)
  if (!linked) return { repaired: false, reason: 'not_registration_order' }
  const rows = await payload.find({
    collection: ORDERS_COLLECTION,
    where: { orderReference: { equals: orderReference } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const order = rows.docs[0]
  if (!order) return { repaired: false, reason: 'order_not_found' }
  if (order.paymentStatus !== 'paid') return { repaired: false, reason: 'order_not_paid' }
  try {
    await notifySettledCoursePurchase(payload, orderReference, false)
    return { repaired: true }
  } catch (err) {
    payload.logger?.error?.({
      msg: 'registration_post_payment_artifacts_failed',
      orderReference,
      error: err instanceof Error ? err.message : 'unknown',
    })
    return { repaired: false, reason: 'notify_failed' }
  }
}
