import type { Payload } from 'payload'

import {
  checkoutPagePath,
  parseCheckoutReturnLocale,
  type CheckoutReturnLocale,
} from '@/lib/checkout-return-locale'
import { ORDERS_COLLECTION, REGISTRATION_REQUESTS_COLLECTION } from '@/lib/constants'
import type { HypReturnConfirmationResult } from '@/services/hyp-return-confirmation'
import type { Order } from '@/payload-types'

export type HypReturnJourney = 'recorded_course' | 'registration' | 'gift' | 'unknown'

const ORDER_REF_RE = /^SEA-\d{8}-[0-9A-F]{10}$/i

export function isPublicOrderReference(value: string | null | undefined): boolean {
  const ref = String(value || '').trim()
  return ORDER_REF_RE.test(ref)
}

export function classifyOrderJourneyFromOrder(order: Order | null | undefined): HypReturnJourney {
  if (!order) return 'unknown'

  const reg =
    order.registrationRequest != null &&
    (typeof order.registrationRequest === 'number' || typeof order.registrationRequest === 'object')
  if (reg) return 'registration'

  const types = new Set(
    (order.items ?? [])
      .map((row) => String(row.productType || '').trim())
      .filter(Boolean),
  )
  if (types.size === 0) return 'unknown'
  if (types.size === 1 && types.has('gift_product')) return 'gift'
  if (types.has('online_course') && !types.has('gift_product') && types.size === 1) {
    return 'recorded_course'
  }
  return 'unknown'
}

export async function loadOrderForHypReturn(
  payload: Payload,
  orderReference: string,
): Promise<Order | null> {
  if (!isPublicOrderReference(orderReference)) return null
  const result = await payload.find({
    collection: ORDERS_COLLECTION,
    where: { orderReference: { equals: orderReference.trim() } },
    limit: 1,
    depth: 1,
    overrideAccess: true,
  })
  return result.docs[0] ?? null
}

export async function resolveHypReturnJourney(
  payload: Payload,
  orderReference: string | null | undefined,
): Promise<{ journey: HypReturnJourney; order: Order | null }> {
  if (!orderReference || !isPublicOrderReference(orderReference)) {
    return { journey: 'unknown', order: null }
  }
  const order = await loadOrderForHypReturn(payload, orderReference)
  return { journey: classifyOrderJourneyFromOrder(order), order }
}

function readPreferredLocaleFromSnapshot(order: Order | null): CheckoutReturnLocale | null {
  const snap = order?.customerSnapshot as { preferredLocale?: unknown } | null | undefined
  if (snap?.preferredLocale != null) {
    return parseCheckoutReturnLocale(snap.preferredLocale)
  }
  return null
}

export async function resolveHypReturnLocale(
  payload: Payload,
  journey: HypReturnJourney,
  order: Order | null,
  checkoutCookieLocale: CheckoutReturnLocale,
): Promise<CheckoutReturnLocale> {
  if (journey === 'recorded_course') return checkoutCookieLocale

  const fromSnapshot = readPreferredLocaleFromSnapshot(order)
  if (fromSnapshot) return fromSnapshot

  if (order?.registrationRequest != null) {
    const regId =
      typeof order.registrationRequest === 'object'
        ? order.registrationRequest.id
        : order.registrationRequest
    try {
      const reg = await payload.findByID({
        collection: REGISTRATION_REQUESTS_COLLECTION,
        id: regId,
        depth: 0,
        overrideAccess: true,
      })
      return parseCheckoutReturnLocale(reg.preferredLocale)
    } catch {
      return 'ar'
    }
  }

  return 'ar'
}

export function hypReturnFrontendPath(journey: HypReturnJourney, locale: CheckoutReturnLocale): string {
  if (journey === 'recorded_course') return checkoutPagePath(locale)
  const prefix = locale === 'en' ? '/en' : ''
  if (journey === 'registration') return `${prefix}/registration-payment-return.html`
  if (journey === 'gift') return `${prefix}/gift-payment-return.html`
  return `${prefix}/payment-return.html`
}

export function mapHypReturnConfirmationToPaymentQuery(result: HypReturnConfirmationResult): string {
  const qs = new URLSearchParams()
  if (result.orderReference) qs.set('order', result.orderReference)
  if (result.paid) qs.set('payment', 'success')
  else if (result.pending) qs.set('payment', 'pending')
  else if (result.declined) qs.set('payment', 'failed')
  else if (
    result.code === 'ORDER_EXPIRED_PAYMENT_RECEIVED' ||
    result.code === 'SETTLEMENT_INCONSISTENT' ||
    (result.code === 'ORDER_REFERENCE_MISMATCH' && result.hypTransactionId) ||
    (result.code === 'CURRENCY_MISMATCH' && result.hypTransactionId)
  ) {
    qs.set('payment', 'pending')
  } else if (result.invalid) qs.set('payment', 'invalid')
  else qs.set('payment', 'error')
  return qs.toString()
}

export async function buildHypReturnFrontendUrl(
  payload: Payload,
  frontendBase: string,
  result: HypReturnConfirmationResult,
  checkoutCookieLocale: CheckoutReturnLocale,
): Promise<string> {
  const frontend = frontendBase.replace(/\/+$/, '')
  const qs = mapHypReturnConfirmationToPaymentQuery(result)
  const { journey, order } = await resolveHypReturnJourney(payload, result.orderReference)
  const locale = await resolveHypReturnLocale(payload, journey, order, checkoutCookieLocale)
  const path = hypReturnFrontendPath(journey, locale)
  return `${frontend}${path}?${qs}`
}