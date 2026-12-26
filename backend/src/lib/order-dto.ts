import type { PaymentVerificationStatus } from '@/lib/commerce-constants'
import type { Order } from '@/payload-types'
import type { StudentOrderPaymentState } from '@/lib/student-order-payment-state'
import { orderExpired } from '@/services/commerce-payment-state'

export type StudentOrderSummary = {
  orderReference: string
  currency: string
  totalMinor: number
  orderStatus: string
  paymentStatus: string
  fulfillmentStatus: string
  createdAt: string
  expiresAt: string | null
  orderExpired: boolean
  paymentVerificationStatus: PaymentVerificationStatus | null
  paymentSettled: boolean
  course?: { slug: string; title: string }
}

export function toStudentOrderSummary(
  order: Order,
  paymentState?: StudentOrderPaymentState,
): StudentOrderSummary {
  const first = order.items?.[0]
  return {
    orderReference: order.orderReference,
    currency: order.currency ?? '',
    totalMinor: order.totalMinor ?? 0,
    orderStatus: order.orderStatus ?? 'pending',
    paymentStatus: order.paymentStatus ?? 'unpaid',
    fulfillmentStatus: order.fulfillmentStatus ?? 'unfulfilled',
    createdAt: order.createdAt,
    expiresAt: paymentState?.expiresAt ?? order.expiresAt ?? null,
    orderExpired: paymentState?.orderExpired ?? orderExpired(order.expiresAt),
    paymentVerificationStatus: paymentState?.paymentVerificationStatus ?? null,
    paymentSettled: paymentState?.paymentSettled ?? false,
    course: first
      ? { slug: first.slugSnapshot ?? '', title: first.titleSnapshot ?? '' }
      : undefined,
  }
}