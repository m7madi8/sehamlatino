import { createHash, randomBytes } from 'node:crypto'

import type { PoolClient } from 'pg'
import type { Payload } from 'payload'

import type { DisplayCurrency } from '@/lib/catalog-currency'
import { DEFAULT_PENDING_ORDER_TTL_SECONDS } from '@/lib/commerce-constants'
import type { OrderPricingSnapshot } from '@/lib/commerce-constants'
import { generateOrderReference } from '@/lib/order-reference'
import { snapshotAccessPolicy } from '@/lib/access-policy-snapshot'
import { resolveCourseAccessPolicyForGrant } from '@/lib/bachata-course-access'
import type { AccessDurationPolicy } from '@/lib/catalog-access-duration'
import { assertIntegerMinor } from '@/lib/money-minor'
import { withPgTransaction } from '@/lib/pg-pool'
import type { Student } from '@/payload-types'
import { CommerceError } from '@/services/commerce-errors'
import {
  assertCourseCommerciallyPurchasable,
  resolveAuthoritativePrice,
} from '@/services/pricing-authority'
import {
  assertNoBlockingOwnership,
  findResumablePendingCourseOrder,
  loadCourseBySlug,
} from '@/services/purchase-eligibility'
import { getConfiguredPaymentProvider } from '@/services/payment-provider'
import { recordSecurityAudit } from '@/services/audit-log'

export type CheckoutRequest = {
  courseSlug: string
  currency: DisplayCurrency
  idempotencyKey: string
  /** Snapshot for commerce notification locale (L3). */
  checkoutLocale?: 'ar' | 'en'
}

export type CheckoutResult = {
  orderReference: string
  orderStatus: 'pending'
  paymentStatus: 'unpaid'
  fulfillmentStatus: 'unfulfilled'
  currency: DisplayCurrency
  totalMinor: number
  expiresAt: string
  paymentProvider: 'unconfigured' | string
  checkoutAvailable: boolean
}

export type CheckoutOrderRow = {
  id: number
  order_reference: string
  order_status: string
  payment_status: string
  fulfillment_status: string
  currency: DisplayCurrency
  total_minor: string | number
  expires_at: Date | string | null
}

function fingerprintRequest(input: CheckoutRequest): string {
  return createHash('sha256')
    .update(`${input.courseSlug}|${input.currency}|${input.idempotencyKey}`)
    .digest('hex')
}

export function isUniqueViolation(err: unknown, constraintHint?: string): boolean {
  if (!err || typeof err !== 'object') return false
  const code = 'code' in err ? String((err as { code?: unknown }).code ?? '') : ''
  const constraint =
    'constraint' in err ? String((err as { constraint?: unknown }).constraint ?? '') : ''
  const message = err instanceof Error ? err.message : String(err)
  if (code !== '23505' && !/duplicate key/i.test(message)) return false
  if (!constraintHint) return true
  return constraint.includes(constraintHint) || message.includes(constraintHint)
}

export async function assertCheckoutEligibility(
  payload: Payload,
  studentId: number,
  input: Pick<CheckoutRequest, 'courseSlug' | 'currency'>,
): Promise<void> {
  const course = await loadCourseBySlug(payload, input.courseSlug)
  assertCourseCommerciallyPurchasable(course, input.currency)
  await assertNoBlockingOwnership(payload, studentId, course.id)
}

export async function loadIdempotentCheckout(
  client: PoolClient,
  studentId: number,
  idemKey: string,
  fingerprint: string,
): Promise<CheckoutResult | null> {
  const existing = await client.query<{
    request_fingerprint: string
    order_id: number
  }>(
    `SELECT request_fingerprint, order_id
     FROM checkout_idempotency
     WHERE student_id = $1 AND idempotency_key = $2
     LIMIT 1
     FOR UPDATE`,
    [studentId, idemKey],
  )

  const row = existing.rows[0]
  if (!row) return null

  if (row.request_fingerprint !== fingerprint) {
    throw new CommerceError(
      'Idempotency key was already used with different checkout parameters.',
      'idempotency_conflict',
      409,
    )
  }

  const order = await client.query<CheckoutOrderRow>(
    `SELECT id, order_reference, order_status, payment_status, fulfillment_status,
            currency, total_minor, expires_at
     FROM orders WHERE id = $1`,
    [row.order_id],
  )
  const doc = order.rows[0]
  if (!doc) {
    throw new CommerceError('Idempotent checkout is inconsistent.', 'idempotency_orphan', 500)
  }
  return presentCheckout(doc)
}

async function resumePendingCourseCheckout(
  payload: Payload,
  student: Student,
  input: CheckoutRequest,
  fingerprint: string,
): Promise<CheckoutResult | null> {
  const course = await loadCourseBySlug(payload, input.courseSlug)
  const pending = await findResumablePendingCourseOrder(
    payload,
    student.id,
    course.id,
    input.currency,
  )
  if (!pending) return null

  return withPgTransaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', [
      `checkout-student:${student.id}`,
      input.idempotencyKey,
    ])
    const replay = await loadIdempotentCheckout(
      client,
      student.id,
      input.idempotencyKey,
      fingerprint,
    )
    if (replay) return replay

    const order = await client.query<CheckoutOrderRow>(
      `SELECT id, order_reference, order_status, payment_status, fulfillment_status,
              currency, total_minor, expires_at
       FROM orders WHERE id = $1`,
      [pending.orderId],
    )
    const doc = order.rows[0]
    if (!doc) return null
    return presentCheckout(doc)
  })
}

export async function createCheckoutOrder(
  payload: Payload,
  student: Student,
  input: CheckoutRequest,
): Promise<CheckoutResult> {
  const idemKey = input.idempotencyKey.trim()
  if (!idemKey || idemKey.length > 128) {
    throw new CommerceError('Invalid idempotency key.', 'validation_error', 400)
  }

  const fingerprint = fingerprintRequest(input)

  const replayUnderLock = async (): Promise<CheckoutResult | null> =>
    withPgTransaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', [
        `checkout-student:${student.id}`,
        idemKey,
      ])
      return loadIdempotentCheckout(client, student.id, idemKey, fingerprint)
    })

  // Idempotent replay must win over pending-order eligibility checks.
  const earlyReplay = await replayUnderLock()
  if (earlyReplay) return earlyReplay

  // Eligibility uses Payload (catalog/entitlements). New-order persistence is a single PG transaction.
  await assertCheckoutEligibility(payload, student.id, input)

  const resumed = await resumePendingCourseCheckout(payload, student, input, fingerprint)
  if (resumed) return resumed

  const course = await loadCourseBySlug(payload, input.courseSlug)

  const { amountMinor, snapshot } = resolveAuthoritativePrice(course, input.currency)
  const totalMinor = assertIntegerMinor(amountMinor, 'totalMinor')
  const policy = resolveCourseAccessPolicyForGrant(
    course.slug,
    (course.accessDuration ?? { kind: 'calendar_months', value: 12 }) as AccessDurationPolicy,
  )
  const accessSnapshot = snapshotAccessPolicy({
    courseId: course.id,
    courseSlug: course.slug,
    policy,
  })

  const title = typeof course.title === 'string' && course.title.trim() ? course.title : course.slug
  const now = new Date()
  const expiresAt = new Date(now.getTime() + DEFAULT_PENDING_ORDER_TTL_SECONDS * 1000)
  const orderReference = generateOrderReference(now)
  const itemId = randomBytes(12).toString('hex')

  let result: CheckoutResult
  try {
    result = await withPgTransaction(async (client) => {
      // Serialize checkout creates for this student+key; also covers concurrent first inserts.
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', [
        `checkout-student:${student.id}`,
        idemKey,
      ])

      const replay = await loadIdempotentCheckout(client, student.id, idemKey, fingerprint)
      if (replay) return replay

      const lockedPending = await client.query<CheckoutOrderRow>(
        `SELECT o.id, o.order_reference, o.order_status, o.payment_status, o.fulfillment_status,
                o.currency, o.total_minor, o.expires_at
         FROM orders o
         INNER JOIN orders_items oi ON oi._parent_id = o.id
         WHERE o.student_id = $1
           AND o.order_status = 'pending'::enum_orders_order_status
           AND o.payment_status = 'unpaid'::enum_orders_payment_status
           AND oi.course_id = $2
           AND o.currency = $3::enum_orders_currency
         LIMIT 1`,
        [student.id, course.id, input.currency],
      )
      if (lockedPending.rows[0]) {
        return presentCheckout(lockedPending.rows[0])
      }

      const customerSnapshot = {
        studentId: student.id,
        email: student.email,
        firstName: student.firstName,
        lastName: student.lastName,
        checkoutLocale: input.checkoutLocale ?? 'ar',
        snapshottedAt: now.toISOString(),
      }

      const inserted = await client.query<{ id: number }>(
        `INSERT INTO orders (
          order_reference, student_id, order_status, payment_status, fulfillment_status,
          currency, subtotal_minor, discount_minor, tax_minor, total_minor,
          pricing_snapshot, customer_snapshot, expires_at, updated_at, created_at
        ) VALUES (
          $1, $2,
          'pending'::enum_orders_order_status,
          'unpaid'::enum_orders_payment_status,
          'unfulfilled'::enum_orders_fulfillment_status,
          $3::enum_orders_currency,
          $4, 0, 0, $4,
          $5::jsonb, $6::jsonb, $7::timestamptz, now(), now()
        )
        RETURNING id`,
        [
          orderReference,
          student.id,
          input.currency,
          totalMinor,
          JSON.stringify(snapshot),
          JSON.stringify(customerSnapshot),
          expiresAt.toISOString(),
        ],
      )
      const orderId = inserted.rows[0]!.id

      await client.query(
        `INSERT INTO orders_items (
          id, _order, _parent_id, course_id, product_type, title_snapshot, slug_snapshot,
          quantity, unit_price_minor, currency, line_total_minor,
          access_policy_snapshot_kind, access_policy_snapshot_value,
          access_policy_snapshot_course_id, access_policy_snapshot_course_slug,
          access_policy_snapshot_snapshotted_at
        ) VALUES (
          $1, 1, $2, $3, 'online_course'::enum_orders_items_product_type,
          $4, $5, 1, $6, $7::enum_orders_items_currency, $6,
          $8::enum_orders_items_access_policy_snapshot_kind, $9, $10, $11, $12::timestamptz
        )`,
        [
          itemId,
          orderId,
          course.id,
          title,
          course.slug,
          totalMinor,
          input.currency,
          accessSnapshot.kind,
          accessSnapshot.value ?? null,
          accessSnapshot.courseId,
          accessSnapshot.courseSlug,
          accessSnapshot.snapshottedAt,
        ],
      )

      await client.query(
        `INSERT INTO checkout_idempotency (
          student_id, idempotency_key, request_fingerprint, order_id, updated_at, created_at
        ) VALUES ($1, $2, $3, $4, now(), now())`,
        [student.id, idemKey, fingerprint, orderId],
      )

      return presentCheckout({
        id: orderId,
        order_reference: orderReference,
        order_status: 'pending',
        payment_status: 'unpaid',
        fulfillment_status: 'unfulfilled',
        currency: input.currency,
        total_minor: totalMinor,
        expires_at: expiresAt,
      })
    })
  } catch (err) {
    if (isUniqueViolation(err, 'checkout_idempotency_student_idempotency_key')) {
      // Concurrent winner committed — replay under a fresh lock.
      const replayed = await replayUnderLock()
      if (replayed) return replayed
    }
    throw err
  }

  await recordSecurityAudit(payload, 'order_created', {
    actorType: 'student',
    actorId: student.id,
    subjectType: 'order',
    subjectId: result.orderReference,
    metadata: { currency: input.currency, totalMinor, courseSlug: course.slug },
  })

  return result
}

export function presentCheckout(order: CheckoutOrderRow): CheckoutResult {
  const provider = getConfiguredPaymentProvider()
  const totalMinor = assertIntegerMinor(Number(order.total_minor), 'totalMinor')
  const expiresAt =
    order.expires_at instanceof Date
      ? order.expires_at.toISOString()
      : order.expires_at
        ? String(order.expires_at)
        : new Date().toISOString()

  return {
    orderReference: order.order_reference,
    orderStatus: 'pending',
    paymentStatus: order.payment_status as 'unpaid',
    fulfillmentStatus: order.fulfillment_status as 'unfulfilled',
    currency: order.currency,
    totalMinor,
    expiresAt,
    paymentProvider: provider,
    checkoutAvailable: provider !== 'unconfigured',
  }
}

export async function rejectClientTamperedPricing(
  _clientAmountMinor: unknown,
  _authoritative: OrderPricingSnapshot,
): Promise<void> {
  if (_clientAmountMinor !== undefined) {
    throw new CommerceError('Client-supplied prices are not accepted.', 'price_tampering', 400)
  }
}
