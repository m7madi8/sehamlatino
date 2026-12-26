import { resolveEmailLogoUrl } from '@/email/assets'
import { SUPPORT_EMAIL } from '@/lib/email-identity'
import type { DisplayCurrency } from '@/lib/catalog-currency'
import { isDisplayCurrency } from '@/lib/catalog-currency'
import { getEnv } from '@/lib/env'
import type { CommerceInvoiceDocument, InvoiceLineItem } from '@/invoice/types'

type OrderItemRow = {
  titleSnapshot?: string
  quantity?: number
  unitPriceMinor?: number
  lineTotalMinor?: number
}

type OrderLike = {
  orderReference: string
  subtotalMinor?: number
  discountMinor?: number
  taxMinor?: number
  totalMinor?: number
  currency?: string
  paymentStatus?: string
  paidAt?: string | null
  items?: OrderItemRow[]
  customerSnapshot?: unknown
}

type InvoiceLike = {
  invoiceNumber: string
  amountMinor: number
  currency: DisplayCurrency
  issuedAt: string
  customerName?: string
  customerEmail?: string
  paymentReference?: string
}

export function resolveInvoiceLocale(order: OrderLike): 'ar' | 'en' {
  const snap = order.customerSnapshot
  if (snap && typeof snap === 'object' && !Array.isArray(snap)) {
    const locale = (snap as { checkoutLocale?: string }).checkoutLocale
    if (locale === 'en') return 'en'
  }
  return 'ar'
}

export function buildCommerceInvoiceDocument(
  order: OrderLike,
  invoice: InvoiceLike,
): CommerceInvoiceDocument | null {
  if (!isDisplayCurrency(invoice.currency)) return null

  const lineItems: InvoiceLineItem[] = (order.items ?? [])
    .map((row) => {
      const description = row.titleSnapshot?.trim() ?? ''
      const quantity = typeof row.quantity === 'number' && row.quantity > 0 ? row.quantity : 1
      const unitPriceMinor = typeof row.unitPriceMinor === 'number' ? row.unitPriceMinor : 0
      const lineTotalMinor =
        typeof row.lineTotalMinor === 'number' ? row.lineTotalMinor : unitPriceMinor * quantity
      if (!description) return null
      return { description, quantity, unitPriceMinor, lineTotalMinor }
    })
    .filter((r): r is InvoiceLineItem => r !== null)

  const subtotalMinor = typeof order.subtotalMinor === 'number' ? order.subtotalMinor : invoice.amountMinor
  const discountMinor = typeof order.discountMinor === 'number' ? order.discountMinor : 0
  const taxMinor = typeof order.taxMinor === 'number' ? order.taxMinor : 0
  const totalMinor = typeof order.totalMinor === 'number' ? order.totalMinor : invoice.amountMinor
  const paymentSettled = order.paymentStatus === 'paid'
  const amountPaidMinor = paymentSettled ? totalMinor : 0
  const balanceDueMinor = paymentSettled ? 0 : Math.max(0, totalMinor - amountPaidMinor)

  let academyUrl: string | null = null
  try {
    academyUrl = getEnv().FRONTEND_URL.replace(/\/$/, '') || null
  } catch {
    academyUrl = null
  }

  const locale = resolveInvoiceLocale(order)
  const snapshot = order.customerSnapshot as
    | { phoneE164?: string; location?: string }
    | null
    | undefined

  return {
    locale,
    invoiceNumber: invoice.invoiceNumber,
    orderReference: order.orderReference,
    issuedAt: invoice.issuedAt,
    customerName: invoice.customerName?.trim() ?? '',
    customerEmail: invoice.customerEmail?.trim() ?? '',
    customerPhone: snapshot?.phoneE164?.trim() || undefined,
    customerLocation: snapshot?.location?.trim() || undefined,
    paymentReference: invoice.paymentReference?.trim() || undefined,
    currency: invoice.currency,
    lineItems,
    subtotalMinor,
    discountMinor,
    taxMinor,
    totalMinor,
    amountPaidMinor,
    balanceDueMinor,
    paymentSettled,
    paidAt: order.paidAt ?? undefined,
    logoUrl: resolveEmailLogoUrl(),
    academyUrl,
    supportEmail: SUPPORT_EMAIL,
  }
}
