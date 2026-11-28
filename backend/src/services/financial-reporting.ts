import type { Payload } from 'payload'
import type { DisplayCurrency } from '@/lib/catalog-currency'
import { ORDERS_COLLECTION, PAYMENTS_COLLECTION } from '@/lib/constants'

export type CurrencyRevenueTotals = Record<DisplayCurrency, { grossMinor: number; netMinor: number; paidOrders: number }>

export async function summarizeVerifiedRevenueByCurrency(payload: Payload): Promise<CurrencyRevenueTotals> {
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
    const currency = order.currency as DisplayCurrency
    if (!base[currency]) continue
    const total = Number(order.totalMinor ?? 0)
    if (!Number.isInteger(total)) continue
    base[currency].grossMinor += total
    base[currency].netMinor += total
    base[currency].paidOrders += 1
  }

  const payments = await payload.find({
    collection: PAYMENTS_COLLECTION,
    where: { verificationStatus: { equals: 'verified' } },
    limit: 5000,
    overrideAccess: true,
  })

  void payments
  return base
}

export async function countPendingOrders(payload: Payload): Promise<number> {
  const result = await payload.count({
    collection: ORDERS_COLLECTION,
    where: { orderStatus: { equals: 'pending' } },
    overrideAccess: true,
  })
  return result.totalDocs
}