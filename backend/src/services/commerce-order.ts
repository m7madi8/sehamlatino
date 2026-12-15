import type { Payload } from 'payload'

import type { DisplayCurrency } from '@/lib/catalog-currency'
import { ORDERS_COLLECTION } from '@/lib/constants'
import { CommerceError } from '@/services/commerce-errors'
import type { Order } from '@/payload-types'

export async function loadOrderByReference(
  payload: Payload,
  orderReference: string,
): Promise<Order | null> {
  const ref = orderReference.trim()
  if (!ref) return null
  const result = await payload.find({
    collection: ORDERS_COLLECTION,
    where: { orderReference: { equals: ref } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  return result.docs[0] ?? null
}

export function assertOrderChargeable(order: Order): void {
  if (order.paymentStatus === 'paid' || order.paymentStatus === 'refunded') {
    throw new CommerceError('Order is already settled.', 'order_not_chargeable', 409)
  }
  if (order.orderStatus === 'cancelled' || order.orderStatus === 'expired') {
    throw new CommerceError('Order is no longer chargeable.', 'order_not_chargeable', 409)
  }
}

export function orderDisplayCurrency(order: Order): DisplayCurrency {
  const currency = String(order.currency || '').trim().toUpperCase()
  if (currency !== 'ILS' && currency !== 'USD' && currency !== 'EUR') {
    throw new CommerceError('Order currency is invalid.', 'validation_error', 500)
  }
  return currency
}