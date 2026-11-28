import { createHash } from 'node:crypto'

import type { Payload } from 'payload'

import type { DisplayCurrency } from '@/lib/catalog-currency'
import { CHECKOUT_IDEMPOTENCY_COLLECTION, ORDERS_COLLECTION } from '@/lib/constants'
import { DEFAULT_PENDING_ORDER_TTL_SECONDS } from '@/lib/commerce-constants'
import type { OrderPricingSnapshot } from '@/lib/commerce-constants'
import { generateOrderReference } from '@/lib/order-reference'
import { snapshotAccessPolicy } from '@/lib/access-policy-snapshot'
import type { AccessDurationPolicy } from '@/lib/catalog-access-duration'
import type { Student } from '@/payload-types'
import { CommerceError } from '@/services/commerce-errors'
import {
  assertCourseCommerciallyPurchasable,
  resolveAuthoritativePrice,
} from '@/services/pricing-authority'
import { assertNoBlockingOwnership, loadCourseBySlug } from '@/services/purchase-eligibility'
import { getConfiguredPaymentProvider } from '@/services/payment-provider'
import { recordSecurityAudit } from '@/services/audit-log'

export type CheckoutRequest = {
  courseSlug: string
  currency: DisplayCurrency
  idempotencyKey: string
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

function fingerprintRequest(input: CheckoutRequest): string {
  return createHash('sha256')
    .update(`${input.courseSlug}|${input.currency}|${input.idempotencyKey}`)
    .digest('hex')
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

export async function createCheckoutOrder(
  payload: Payload,
  student: Student,
  input: CheckoutRequest,
): Promise<CheckoutResult> {
  const idemKey = input.idempotencyKey.trim()
  if (!idemKey || idemKey.length > 128) {
    throw new CommerceError('Invalid idempotency key.', 'validation_error', 400)
  }

  const existing = await payload.find({
    collection: CHECKOUT_IDEMPOTENCY_COLLECTION,
    where: {
      and: [{ student: { equals: student.id } }, { idempotencyKey: { equals: idemKey } }],
    },
    limit: 1,
    depth: 1,
    overrideAccess: true,
  })

  if (existing.docs[0]) {
    const row = existing.docs[0]
    const fp = fingerprintRequest(input)
    if (row.requestFingerprint !== fp) {
      throw new CommerceError(
        'Idempotency key was already used with different checkout parameters.',
        'idempotency_conflict',
        409,
      )
    }
    const order =
      typeof row.order === 'object'
        ? row.order
        : await payload.findByID({
            collection: ORDERS_COLLECTION,
            id: row.order as number,
            overrideAccess: true,
          })
    return presentCheckout(order as {
      orderReference: string
      orderStatus: 'pending'
      paymentStatus: string
      fulfillmentStatus: string
      currency: DisplayCurrency
      totalMinor: number
      expiresAt?: string | null
    })
  }

  await assertCheckoutEligibility(payload, student.id, input)
  const course = await loadCourseBySlug(payload, input.courseSlug)

  const { amountMinor, snapshot } = resolveAuthoritativePrice(course, input.currency)
  const policy = (course.accessDuration ?? { kind: 'calendar_months', value: 12 }) as AccessDurationPolicy
  const accessSnapshot = snapshotAccessPolicy({
    courseId: course.id,
    courseSlug: course.slug,
    policy,
  })

  const title = typeof course.title === 'string' && course.title.trim() ? course.title : course.slug
  const now = new Date()
  const expiresAt = new Date(now.getTime() + DEFAULT_PENDING_ORDER_TTL_SECONDS * 1000)

  const orderReference = generateOrderReference(now)

  const order = await payload.create({
    collection: ORDERS_COLLECTION,
    data: {
      orderReference,
      student: student.id,
      orderStatus: 'pending',
      paymentStatus: 'unpaid',
      fulfillmentStatus: 'unfulfilled',
      currency: input.currency,
      subtotalMinor: amountMinor,
      discountMinor: 0,
      taxMinor: 0,
      totalMinor: amountMinor,
      pricingSnapshot: snapshot,
      customerSnapshot: {
        studentId: student.id,
        email: student.email,
        firstName: student.firstName,
        lastName: student.lastName,
        snapshottedAt: now.toISOString(),
      },
      items: [
        {
          course: course.id,
          productType: 'online_course',
          titleSnapshot: title,
          slugSnapshot: course.slug,
          quantity: 1,
          unitPriceMinor: amountMinor,
          currency: input.currency,
          lineTotalMinor: amountMinor,
          accessPolicySnapshot: accessSnapshot,
        },
      ],
      expiresAt: expiresAt.toISOString(),
    },
    overrideAccess: true,
  })

  await payload.create({
    collection: CHECKOUT_IDEMPOTENCY_COLLECTION,
    data: {
      student: student.id,
      idempotencyKey: idemKey,
      requestFingerprint: fingerprintRequest(input),
      order: order.id,
    },
    overrideAccess: true,
  })

  await recordSecurityAudit(payload, 'order_created', {
    actorType: 'student',
    actorId: student.id,
    subjectType: 'order',
    subjectId: orderReference,
    metadata: { currency: input.currency, totalMinor: amountMinor, courseSlug: course.slug },
  })

  return presentCheckout(order as Parameters<typeof presentCheckout>[0])
}

function presentCheckout(order: {
  orderReference: string
  orderStatus: 'pending'
  paymentStatus: string
  fulfillmentStatus: string
  currency: DisplayCurrency
  totalMinor: number
  expiresAt?: string | null
}): CheckoutResult {
  const provider = getConfiguredPaymentProvider()
  return {
    orderReference: order.orderReference,
    orderStatus: 'pending',
    paymentStatus: order.paymentStatus as 'unpaid',
    fulfillmentStatus: order.fulfillmentStatus as 'unfulfilled',
    currency: order.currency,
    totalMinor: order.totalMinor,
    expiresAt: order.expiresAt ?? new Date().toISOString(),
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