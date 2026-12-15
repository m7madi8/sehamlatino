import type { Payload, Where } from 'payload'

import type { DisplayCurrency } from '@/lib/catalog-currency'
import { DISPLAY_CURRENCIES } from '@/lib/catalog-currency'
import { ORDERS_COLLECTION, PAYMENTS_COLLECTION } from '@/lib/constants'

export type CurrencyRevenueTotals = Record<
  DisplayCurrency,
  { grossMinor: number; netMinor: number; paidOrders: number }
>

export type FinancialPeriodFilters = {
  from?: Date
  to?: Date
}

export type CurrencyFinancialBuckets = Record<
  DisplayCurrency,
  {
    confirmedMinor: number
    confirmedCount: number
    pendingMinor: number
    pendingCount: number
    failedMinor: number
    failedCount: number
  }
>

export type PendingPaymentFollowUp = {
  paymentId: number
  orderId: number
  orderReference?: string
  amountMinor: number
  currency: DisplayCurrency
  verificationStatus: string
  status: string
  createdAt: string
}

function emptyBuckets(): CurrencyFinancialBuckets {
  const base = {} as CurrencyFinancialBuckets
  for (const c of DISPLAY_CURRENCIES) {
    base[c] = {
      confirmedMinor: 0,
      confirmedCount: 0,
      pendingMinor: 0,
      pendingCount: 0,
      failedMinor: 0,
      failedCount: 0,
    }
  }
  return base
}

function paymentDateInRange(iso: string | null | undefined, filters: FinancialPeriodFilters): boolean {
  if (!filters.from && !filters.to) return true
  if (!iso) return false
  const t = new Date(iso).getTime()
  if (filters.from && t < filters.from.getTime()) return false
  if (filters.to && t > filters.to.getTime()) return false
  return true
}

function orderPaidInRange(paidAt: string | null | undefined, filters: FinancialPeriodFilters): boolean {
  return paymentDateInRange(paidAt, filters)
}

export async function summarizeVerifiedRevenueByCurrency(
  payload: Payload,
  filters: FinancialPeriodFilters = {},
): Promise<CurrencyRevenueTotals> {
  const base: CurrencyRevenueTotals = {
    ILS: { grossMinor: 0, netMinor: 0, paidOrders: 0 },
    USD: { grossMinor: 0, netMinor: 0, paidOrders: 0 },
    EUR: { grossMinor: 0, netMinor: 0, paidOrders: 0 },
  }

  const orders = await payload.find({
    collection: ORDERS_COLLECTION,
    where: {
      and: [{ paymentStatus: { equals: 'paid' } }, { orderStatus: { equals: 'confirmed' } }],
    },
    limit: 5000,
    overrideAccess: true,
  })

  for (const order of orders.docs) {
    if (!orderPaidInRange(order.paidAt, filters)) continue
    const currency = order.currency as DisplayCurrency
    if (!base[currency]) continue
    const total = Number(order.totalMinor ?? 0)
    if (!Number.isInteger(total)) continue
    base[currency].grossMinor += total
    base[currency].netMinor += total
    base[currency].paidOrders += 1
  }

  return base
}

export async function summarizeFinancialBucketsByCurrency(
  payload: Payload,
  filters: FinancialPeriodFilters = {},
): Promise<CurrencyFinancialBuckets> {
  const buckets = emptyBuckets()

  const payments = await payload.find({
    collection: PAYMENTS_COLLECTION,
    limit: 5000,
    depth: 0,
    overrideAccess: true,
  })

  for (const payment of payments.docs) {
    const currency = payment.currency as DisplayCurrency
    if (!buckets[currency]) continue
    const amount = Number(payment.amountMinor ?? 0)
    if (!Number.isInteger(amount)) continue

    const anchor = payment.verifiedAt ?? payment.createdAt
    if (!paymentDateInRange(anchor, filters)) continue

    if (payment.verificationStatus === 'verified') {
      buckets[currency].confirmedMinor += amount
      buckets[currency].confirmedCount += 1
    } else if (payment.verificationStatus === 'failed' || payment.status === 'failed') {
      buckets[currency].failedMinor += amount
      buckets[currency].failedCount += 1
    } else {
      buckets[currency].pendingMinor += amount
      buckets[currency].pendingCount += 1
    }
  }

  return buckets
}

export async function listPendingPaymentsFollowUp(
  payload: Payload,
  limit = 25,
): Promise<PendingPaymentFollowUp[]> {
  const where: Where = {
    and: [
      { verificationStatus: { equals: 'unverified' } },
      { status: { not_equals: 'cancelled' } },
    ],
  }

  const payments = await payload.find({
    collection: PAYMENTS_COLLECTION,
    where,
    sort: '-createdAt',
    limit,
    depth: 1,
    overrideAccess: true,
  })

  return payments.docs.map((p) => {
    const order = typeof p.order === 'object' ? p.order : null
    return {
      paymentId: p.id,
      orderId: order?.id ?? (typeof p.order === 'number' ? p.order : 0),
      orderReference: order?.orderReference,
      amountMinor: p.amountMinor,
      currency: p.currency as DisplayCurrency,
      verificationStatus: p.verificationStatus,
      status: p.status,
      createdAt: p.createdAt,
    }
  })
}

export function buildFinancialReportCsv(
  revenue: CurrencyRevenueTotals,
  buckets: CurrencyFinancialBuckets,
): string {
  const lines = [
    'currency,confirmed_minor,confirmed_payments,pending_minor,pending_payments,failed_minor,failed_payments,paid_orders,revenue_minor',
  ]
  for (const currency of DISPLAY_CURRENCIES) {
    const b = buckets[currency]
    const r = revenue[currency]
    lines.push(
      [
        currency,
        b.confirmedMinor,
        b.confirmedCount,
        b.pendingMinor,
        b.pendingCount,
        b.failedMinor,
        b.failedCount,
        r.paidOrders,
        r.netMinor,
      ].join(','),
    )
  }
  return lines.join('\n')
}

export async function countPendingOrders(payload: Payload): Promise<number> {
  const result = await payload.count({
    collection: ORDERS_COLLECTION,
    where: { orderStatus: { equals: 'pending' } },
    overrideAccess: true,
  })
  return result.totalDocs
}