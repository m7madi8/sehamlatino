import { createHash, randomBytes } from 'node:crypto'
import type { Payload } from 'payload'

import { ORDERS_COLLECTION, PAYMENTS_COLLECTION, REGISTRATION_REQUESTS_COLLECTION } from '@/lib/constants'
import { validatePaymentCheckoutUrl } from '@/lib/validate-payment-url'
import type { Order, Payment, RegistrationRequest } from '@/payload-types'

const PUBLIC_ORIGIN = 'https://www.sehamlatino.co'

export function createRegistrationPaymentLinkToken(): string {
  return randomBytes(32).toString('hex')
}

export function hashRegistrationPaymentLinkToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function brandedRegistrationPaymentUrl(token: string): string {
  return `${PUBLIC_ORIGIN}/pay/${token}`
}

export async function bindRegistrationPaymentLink(
  payload: Payload,
  requestId: number,
  paymentId: number,
): Promise<string> {
  const token = createRegistrationPaymentLinkToken()
  await payload.update({
    collection: REGISTRATION_REQUESTS_COLLECTION,
    id: requestId,
    data: {
      paymentLinkTokenHash: hashRegistrationPaymentLinkToken(token),
      paymentLinkPayment: paymentId,
    },
    overrideAccess: true,
  })
  return brandedRegistrationPaymentUrl(token)
}

type ResolvedRegistrationPaymentLink =
  | { ok: true; checkoutUrl: string }
  | { ok: false; reason: 'invalid' | 'expired' | 'replaced' | 'paid' }

function relationId(value: number | { id: number } | null | undefined): number | null {
  if (typeof value === 'number') return value
  return value?.id ?? null
}

export async function resolveRegistrationPaymentLink(
  payload: Payload,
  token: string,
  now = Date.now(),
): Promise<ResolvedRegistrationPaymentLink> {
  if (!/^[a-f\d]{64}$/i.test(token)) return { ok: false, reason: 'invalid' }
  const rows = await payload.find({
    collection: REGISTRATION_REQUESTS_COLLECTION,
    where: { paymentLinkTokenHash: { equals: hashRegistrationPaymentLinkToken(token) } },
    limit: 1,
    depth: 1,
    overrideAccess: true,
  })
  const request = rows.docs[0] as RegistrationRequest | undefined
  if (!request) return { ok: false, reason: 'invalid' }
  if (request.status === 'paid' || request.status === 'completed') return { ok: false, reason: 'paid' }
  if (request.status !== 'payment_pending') return { ok: false, reason: 'replaced' }

  const paymentId = relationId(request.paymentLinkPayment as RegistrationRequest['paymentLinkPayment'])
  const orderId = relationId(request.linkedOrder as RegistrationRequest['linkedOrder'])
  if (!paymentId || !orderId) return { ok: false, reason: 'replaced' }
  const payment = await payload.findByID({ collection: PAYMENTS_COLLECTION, id: paymentId, overrideAccess: true }) as Payment
  const order = await payload.findByID({ collection: ORDERS_COLLECTION, id: orderId, overrideAccess: true }) as Order
  if (relationId(payment.order as Payment['order']) !== orderId) return { ok: false, reason: 'replaced' }
  if (payment.status === 'succeeded' || payment.verificationStatus === 'verified' || order.paymentStatus === 'paid') {
    return { ok: false, reason: 'paid' }
  }
  if (payment.status !== 'initiated' || payment.verificationStatus !== 'unverified') {
    return { ok: false, reason: 'replaced' }
  }
  if (order.orderStatus !== 'pending' || !order.expiresAt || Date.parse(order.expiresAt) <= now) {
    return { ok: false, reason: 'expired' }
  }
  const attempts = await payload.find({
    collection: PAYMENTS_COLLECTION,
    where: { order: { equals: orderId } },
    sort: '-createdAt',
    limit: 1,
    overrideAccess: true,
  })
  if (attempts.docs[0]?.id !== paymentId) return { ok: false, reason: 'replaced' }
  try {
    return { ok: true, checkoutUrl: validatePaymentCheckoutUrl(request.paymentLinkUrl) }
  } catch {
    return { ok: false, reason: 'invalid' }
  }
}
