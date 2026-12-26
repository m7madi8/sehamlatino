import type { Payload } from 'payload'

import { ORDERS_COLLECTION, REGISTRATION_REQUESTS_COLLECTION } from '@/lib/constants'
import type { RegistrationRequestStatus } from '@/lib/registration-constants'
import { REGISTRATION_PAYMENT_SETTLEMENT_CONTEXT } from '@/hooks/registration-requests'
import { deliverRegistrationPaymentConfirmedWhatsApp } from '@/services/whatsapp-registration-payment'

type StatusHistoryRow = {
  fromStatus?: string | null
  toStatus: string
  changedAt: string
  actorId?: number | null
  note?: string | null
}

function appendHistory(existing: StatusHistoryRow[] | null | undefined, row: StatusHistoryRow) {
  return [...(existing ?? []), row]
}

/** After Hyp VERIFY settlement, advance linked registration request. */
export async function fulfillRegistrationRequestAfterOrderPaid(
  payload: Payload,
  orderReference: string,
  options?: { settlementNote?: string },
): Promise<void> {
  const orders = await payload.find({
    collection: ORDERS_COLLECTION,
    where: { orderReference: { equals: orderReference } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const order = orders.docs[0]
  if (!order) return

  const regId =
    typeof order.registrationRequest === 'object' && order.registrationRequest
      ? order.registrationRequest.id
      : typeof order.registrationRequest === 'number'
        ? order.registrationRequest
        : null
  if (!regId) return

  const doc = await payload.findByID({
    collection: REGISTRATION_REQUESTS_COLLECTION,
    id: regId,
    overrideAccess: true,
  })
  if (!doc) return

  const status = doc.status as RegistrationRequestStatus
  if (status === 'paid' || status === 'completed') return

  const now = new Date().toISOString()
  let next: RegistrationRequestStatus = 'paid'
  if (doc.serviceKind === 'online_course') {
    next = 'completed'
  }

  await payload.update({
    collection: REGISTRATION_REQUESTS_COLLECTION,
    id: regId,
    data: {
      status: next,
      statusHistory: appendHistory(doc.statusHistory as StatusHistoryRow[], {
        fromStatus: status,
        toStatus: next,
        changedAt: now,
        actorId: null,
        note: options?.settlementNote ?? 'payment_settled',
      }),
    },
    overrideAccess: true,
    context: { [REGISTRATION_PAYMENT_SETTLEMENT_CONTEXT]: true },
  })

  const snap = doc.serviceSnapshot as { title?: string } | null
  if (typeof order.totalMinor === 'number') {
    await deliverRegistrationPaymentConfirmedWhatsApp(payload, {
      requestId: regId,
      requestReference: doc.requestReference,
      orderReference: order.orderReference,
      toE164: doc.whatsappE164,
      fullName: doc.fullName,
      serviceTitle: snap?.title ?? 'Seham Latino',
      amountMinor: order.totalMinor,
      currency: String(order.currency ?? 'ILS'),
    })
  }
}