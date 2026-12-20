import type { Payload } from 'payload'

import { PAYMENTS_COLLECTION } from '@/lib/constants'
import type { Student } from '@/payload-types'
import { assertOrderChargeable, loadOrderByReference, orderDisplayCurrency } from '@/services/commerce-order'
import { CommerceError } from '@/services/commerce-errors'
import type { CheckoutResult } from '@/services/checkout'
import {
  getConfiguredPaymentProvider,
  getPaymentProviderAdapter,
  type HostedCheckoutIntent,
} from '@/services/payment-provider'
import type { HypFetchFn } from '@/services/hyp'
import type { Payment } from '@/payload-types'

const COMMERCE_CTX = { commerceSystem: true as const }

async function findReusableInitiatedPayment(
  payload: Payload,
  orderId: number,
): Promise<Payment | null> {
  const rows = await payload.find({
    collection: PAYMENTS_COLLECTION,
    where: {
      and: [
        { order: { equals: orderId } },
        { status: { equals: 'initiated' } },
        { verificationStatus: { equals: 'unverified' } },
      ],
    },
    sort: '-createdAt',
    limit: 1,
    overrideAccess: true,
  })
  return rows.docs[0] ?? null
}

async function ensureInitiatedPayment(
  payload: Payload,
  orderId: number,
  orderReference: string,
  provider: string,
  currency: CheckoutResult['currency'],
  amountMinor: number,
): Promise<Payment> {
  const existing = await findReusableInitiatedPayment(payload, orderId)
  if (existing) {
    if (existing.amountMinor !== amountMinor || existing.currency !== currency) {
      throw new CommerceError('Checkout payment snapshot mismatch.', 'payment_snapshot_mismatch', 500)
    }
    return existing
  }

  return payload.create({
    collection: PAYMENTS_COLLECTION,
    data: {
      order: orderId,
      provider,
      currency,
      amountMinor,
      status: 'initiated',
      verificationStatus: 'unverified',
      providerSessionReference: orderReference,
    },
    overrideAccess: true,
    context: COMMERCE_CTX,
  })
}

async function markPaymentFailed(payload: Payload, paymentId: number): Promise<void> {
  await payload.update({
    collection: PAYMENTS_COLLECTION,
    id: paymentId,
    data: {
      status: 'failed',
      verificationStatus: 'failed',
    },
    overrideAccess: true,
    context: COMMERCE_CTX,
  })
}

export type HostedCheckoutAttachResult = CheckoutResult & {
  checkoutUrl: string
  paymentId: number
}

/**
 * After a pending order exists, create/reuse Payment + Hyp hosted URL.
 */
function orderStudentId(order: { student?: number | { id: number } | null }): number | null {
  if (order.student == null) return null
  return typeof order.student === 'number' ? order.student : order.student.id
}

function hostedCustomerFromOrder(
  order: {
    customerSnapshot?: unknown
  },
  student: Student | null,
): { email: string; firstName?: string; lastName?: string } {
  const snapshot = order.customerSnapshot as
    | {
        email?: string
        firstName?: string
        lastName?: string
        gift?: { senderName?: string; senderEmail?: string }
      }
    | null
    | undefined
  const giftEmail = snapshot?.gift?.senderEmail?.trim()
  if (giftEmail) {
    const parts = (snapshot?.gift?.senderName || '').trim().split(/\s+/).filter(Boolean)
    return {
      email: giftEmail,
      firstName: parts[0] || snapshot?.firstName,
      lastName: parts.slice(1).join(' ') || snapshot?.lastName || undefined,
    }
  }
  if (student?.email) {
    return {
      email: student.email,
      firstName: student.firstName ?? undefined,
      lastName: student.lastName ?? undefined,
    }
  }
  const email = snapshot?.email?.trim()
  if (!email) {
    throw new CommerceError('Checkout customer is missing.', 'validation_error', 500)
  }
  return {
    email,
    firstName: snapshot?.firstName,
    lastName: snapshot?.lastName,
  }
}

export async function attachHostedCheckoutToOrder(
  payload: Payload,
  student: Student | null,
  checkout: CheckoutResult,
  options?: { hypFetch?: HypFetchFn },
): Promise<HostedCheckoutAttachResult> {
  const provider = getConfiguredPaymentProvider()
  const adapter = getPaymentProviderAdapter(options?.hypFetch ? { hypFetch: options.hypFetch } : undefined)
  if (!adapter) {
    throw new CommerceError(
      'Payment processing is not available yet.',
      'payment_provider_unavailable',
      503,
    )
  }

  const order = await loadOrderByReference(payload, checkout.orderReference)
  if (!order) {
    throw new CommerceError('Checkout order not found.', 'order_not_found', 500)
  }
  const ownerId = orderStudentId(order)
  if (student) {
    if (ownerId !== student.id) {
      throw new CommerceError('Order does not belong to this student.', 'forbidden', 403)
    }
  } else if (ownerId != null) {
    throw new CommerceError('Order does not belong to this checkout.', 'forbidden', 403)
  }

  assertOrderChargeable(order)
  const currency = orderDisplayCurrency(order)
  if (currency !== checkout.currency || order.totalMinor !== checkout.totalMinor) {
    throw new CommerceError('Checkout order snapshot mismatch.', 'order_snapshot_mismatch', 500)
  }

  const payment = await ensureInitiatedPayment(
    payload,
    order.id,
    checkout.orderReference,
    provider,
    currency,
    checkout.totalMinor,
  )

  const customer = hostedCustomerFromOrder(order, student)
  let intent: HostedCheckoutIntent
  try {
    intent = await adapter.createHostedCheckoutSession({
      orderReference: checkout.orderReference,
      currency,
      amountMinor: checkout.totalMinor,
      customerEmail: customer.email,
      customerFirstName: customer.firstName,
      customerLastName: customer.lastName,
      expiresAt: checkout.expiresAt,
    })
  } catch (err) {
    await markPaymentFailed(payload, payment.id)
    throw err
  }

  await payload.update({
    collection: PAYMENTS_COLLECTION,
    id: payment.id,
    data: {
      providerSessionReference: intent.sessionReference,
    },
    overrideAccess: true,
    context: COMMERCE_CTX,
  })

  return {
    ...checkout,
    checkoutUrl: intent.redirectUrl,
    paymentId: payment.id,
  }
}