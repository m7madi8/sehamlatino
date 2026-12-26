import type { DisplayCurrency } from '@/lib/catalog-currency'

export {
  ORDERS_COLLECTION,
  PAYMENTS_COLLECTION,
  REFUNDS_COLLECTION,
  CHECKOUT_IDEMPOTENCY_COLLECTION,
} from '@/lib/constants'

export const ORDER_STATUSES = ['pending', 'confirmed', 'cancelled', 'expired'] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]

export const PAYMENT_STATUSES = [
  'unpaid',
  'processing',
  'paid',
  'failed',
  'refunded',
  'partially_refunded',
] as const
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number]

export const FULFILLMENT_STATUSES = ['unfulfilled', 'pending', 'fulfilled', 'failed'] as const
export type FulfillmentStatus = (typeof FULFILLMENT_STATUSES)[number]

export const PAYMENT_RECORD_STATUSES = ['initiated', 'succeeded', 'failed', 'cancelled'] as const
export const PAYMENT_VERIFICATION_STATUSES = [
  'unverified',
  'verified',
  'merchant_verified',
  'failed',
] as const
export type PaymentVerificationStatus = (typeof PAYMENT_VERIFICATION_STATUSES)[number]

export const REFUND_STATUSES = [
  'requested',
  'approved',
  'submitted',
  'confirmed',
  'failed',
  'rejected',
] as const

export const ORDER_PRODUCT_TYPES = [
  'online_course',
  'gift_product',
  'private_lesson',
  'studio_service',
  'self_development',
] as const
export type OrderProductType = (typeof ORDER_PRODUCT_TYPES)[number]

export const DEFAULT_PENDING_ORDER_TTL_SECONDS = 60 * 60 * 24 * 7 // 7 days — documented assumption

export type OrderPricingSnapshot = {
  courseId: number
  courseSlug: string
  currency: DisplayCurrency
  amountMinor: number
  acceptedForPayment: boolean
  commercialReady: boolean
  purchasable: boolean
  snapshottedAt: string
}