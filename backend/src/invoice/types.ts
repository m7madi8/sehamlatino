import type { DisplayCurrency } from '@/lib/catalog-currency'

export type InvoiceLocale = 'ar' | 'en'

export type InvoiceLineItem = {
  description: string
  quantity: number
  unitPriceMinor: number
  lineTotalMinor: number
}

export type CommerceInvoiceDocument = {
  locale: InvoiceLocale
  invoiceNumber: string
  orderReference: string
  issuedAt: string
  customerName: string
  customerEmail: string
  customerPhone?: string
  customerLocation?: string
  paymentReference?: string
  currency: DisplayCurrency
  lineItems: InvoiceLineItem[]
  subtotalMinor: number
  discountMinor: number
  taxMinor: number
  totalMinor: number
  amountPaidMinor: number
  balanceDueMinor: number
  paymentSettled: boolean
  paidAt?: string
  logoUrl: string | null
  academyUrl: string | null
  supportEmail: string
}
