import type { CollectionBeforeChangeHook } from 'payload'

import { generateOrderReference } from '@/lib/order-reference'
import { ORDER_STATUSES, PAYMENT_STATUSES, FULFILLMENT_STATUSES } from '@/lib/commerce-constants'
import { assertIntegerMinor, assertIntegerMinorFields } from '@/lib/money-minor'

const IMMUTABLE_AFTER_CREATE = new Set([
  'orderReference',
  'student',
  'currency',
  'subtotalMinor',
  'discountMinor',
  'taxMinor',
  'totalMinor',
  'pricingSnapshot',
  'customerSnapshot',
  'items',
])

export const assignOrderReference: CollectionBeforeChangeHook = ({ data, operation }) => {
  if (operation === 'create' && data && !data.orderReference) {
    data.orderReference = generateOrderReference()
  }
  return data
}

export const protectOrderFinancialIntegrity: CollectionBeforeChangeHook = ({
  data,
  originalDoc,
  operation,
  req,
}) => {
  if (!data) return data

  if (operation === 'create') {
    assertIntegerMinorFields({
      subtotalMinor: data.subtotalMinor,
      discountMinor: data.discountMinor,
      taxMinor: data.taxMinor,
      totalMinor: data.totalMinor,
    })
    const items = Array.isArray(data.items) ? data.items : []
    for (const [index, item] of items.entries()) {
      const row = item as Record<string, unknown>
      assertIntegerMinor(row.unitPriceMinor, `items[${index}].unitPriceMinor`)
      assertIntegerMinor(row.lineTotalMinor, `items[${index}].lineTotalMinor`)
      if (row.quantity != null) assertIntegerMinor(row.quantity, `items[${index}].quantity`)
    }
    return data
  }

  if (!originalDoc) return data

  const system = req?.context?.commerceSystem === true
  if (system) return data

  for (const key of IMMUTABLE_AFTER_CREATE) {
    const k = key as keyof typeof data
    if (k in data && (data as Record<string, unknown>)[key] !== (originalDoc as Record<string, unknown>)[key]) {
      throw new Error(`Order field ${key} is immutable after creation.`)
    }
  }

  if (data.paymentStatus && data.paymentStatus !== originalDoc.paymentStatus) {
    throw new Error('Payment status can only change through verified payment workflows.')
  }
  if (data.fulfillmentStatus && data.fulfillmentStatus !== originalDoc.fulfillmentStatus) {
    throw new Error('Fulfillment status can only change through authorized fulfillment workflows.')
  }
  if (data.orderStatus && data.orderStatus !== originalDoc.orderStatus) {
    if (!ORDER_STATUSES.includes(data.orderStatus)) {
      throw new Error('Invalid order status.')
    }
    if (!isValidOrderTransition(originalDoc.orderStatus, data.orderStatus)) {
      throw new Error(`Invalid order status transition ${originalDoc.orderStatus} → ${data.orderStatus}.`)
    }
  }

  if (data.totalMinor != null) {
    assertIntegerMinor(data.totalMinor, 'totalMinor')
  }

  void PAYMENT_STATUSES
  void FULFILLMENT_STATUSES
  return data
}

function isValidOrderTransition(from: string, to: string): boolean {
  if (from === to) return true
  if (from === 'pending' && (to === 'cancelled' || to === 'expired' || to === 'confirmed')) return true
  if (from === 'confirmed' && to === 'cancelled') return true
  return false
}