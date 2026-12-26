import type { Payload } from 'payload'

import {
  classifyOrderJourneyFromOrder,
  isPublicOrderReference,
  loadOrderForHypReturn,
  type HypReturnJourney,
} from '@/lib/hyp-return-routing'
import { parseCheckoutReturnLocale, type CheckoutReturnLocale } from '@/lib/checkout-return-locale'
import { REGISTRATION_REQUESTS_COLLECTION } from '@/lib/constants'
import type { PaymentVerificationStatus } from '@/lib/commerce-constants'
import { resolveStudentOrderPaymentState } from '@/lib/student-order-payment-state'
import type { Order } from '@/payload-types'

export type HypReturnViewDto = {
  journey: HypReturnJourney
  locale: CheckoutReturnLocale
  orderReference: string
  orderStatus: string | null
  paymentStatus: string | null
  fulfillmentStatus: string | null
  paymentSettled: boolean
  paymentVerificationStatus: PaymentVerificationStatus | null
  orderExpired: boolean
  serviceTitle: string | null
  requestReference: string | null
  registrationStatus: string | null
}

async function registrationMeta(
  payload: Payload,
  order: Order,
): Promise<{
  requestReference: string | null
  registrationStatus: string | null
  preferredLocale: CheckoutReturnLocale | null
}> {
  if (order.registrationRequest == null) {
    return { requestReference: null, registrationStatus: null, preferredLocale: null }
  }
  const regId =
    typeof order.registrationRequest === 'object' ? order.registrationRequest.id : order.registrationRequest
  try {
    const reg = await payload.findByID({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      id: regId,
      depth: 0,
      overrideAccess: true,
    })
    return {
      requestReference: reg.requestReference ?? null,
      registrationStatus: reg.status ?? null,
      preferredLocale: parseCheckoutReturnLocale(reg.preferredLocale),
    }
  } catch {
    return { requestReference: null, registrationStatus: null, preferredLocale: null }
  }
}

function resolveViewLocale(
  order: Order | null,
  regPreferred: CheckoutReturnLocale | null,
): CheckoutReturnLocale {
  const snap = order?.customerSnapshot as { preferredLocale?: unknown } | null | undefined
  if (snap?.preferredLocale != null) return parseCheckoutReturnLocale(snap.preferredLocale)
  if (regPreferred) return regPreferred
  return 'ar'
}

export async function buildHypReturnView(
  payload: Payload,
  orderReferenceRaw: string,
): Promise<HypReturnViewDto | null> {
  const orderReference = orderReferenceRaw.trim()
  if (!isPublicOrderReference(orderReference)) return null

  const order = await loadOrderForHypReturn(payload, orderReference)
  if (!order) return null

  const journey = classifyOrderJourneyFromOrder(order)
  const paymentState = await resolveStudentOrderPaymentState(payload, order)
  const reg =
    journey === 'registration'
      ? await registrationMeta(payload, order)
      : { requestReference: null, registrationStatus: null, preferredLocale: null }
  const firstItem = order.items?.[0]
  const locale = resolveViewLocale(order, reg.preferredLocale)

  return {
    journey,
    locale,
    orderReference: order.orderReference,
    orderStatus: order.orderStatus ?? null,
    paymentStatus: order.paymentStatus ?? null,
    fulfillmentStatus: order.fulfillmentStatus ?? null,
    paymentSettled: paymentState.paymentSettled,
    paymentVerificationStatus: paymentState.paymentVerificationStatus,
    orderExpired: paymentState.orderExpired,
    serviceTitle: firstItem?.titleSnapshot ?? null,
    requestReference: reg.requestReference,
    registrationStatus: reg.registrationStatus,
  }
}