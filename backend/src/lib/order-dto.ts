import type { Order } from '@/payload-types'

export type StudentOrderSummary = {
  orderReference: string
  currency: string
  totalMinor: number
  orderStatus: string
  paymentStatus: string
  fulfillmentStatus: string
  createdAt: string
  course?: { slug: string; title: string }
}

export function toStudentOrderSummary(order: Order): StudentOrderSummary {
  const first = order.items?.[0]
  return {
    orderReference: order.orderReference,
    currency: order.currency ?? '',
    totalMinor: order.totalMinor ?? 0,
    orderStatus: order.orderStatus ?? 'pending',
    paymentStatus: order.paymentStatus ?? 'unpaid',
    fulfillmentStatus: order.fulfillmentStatus ?? 'unfulfilled',
    createdAt: order.createdAt,
    course: first
      ? { slug: first.slugSnapshot ?? '', title: first.titleSnapshot ?? '' }
      : undefined,
  }
}