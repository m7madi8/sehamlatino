import { randomBytes } from 'node:crypto'

import type { Payload } from 'payload'

import {
  ACADEMY_API_BASE,
  COMMERCE_INVOICES_COLLECTION,
  ORDERS_COLLECTION,
  REGISTRATION_REQUESTS_COLLECTION,
} from '@/lib/constants'
import { getEnv } from '@/lib/env'
import type { DisplayCurrency } from '@/lib/catalog-currency'
import { isDisplayCurrency } from '@/lib/catalog-currency'
import { resolveStudentOrderPaymentState } from '@/lib/student-order-payment-state'
import { enqueueInvoiceEmail } from '@/services/commerce-order-notifications'
import { parseSelectedPackageFromNotes } from '@/lib/registration-email-payload'

type CustomerSnapshot = {
  email?: string
  firstName?: string
  lastName?: string
}

function customerDisplayName(snapshot: CustomerSnapshot | null | undefined): string {
  const parts = [snapshot?.firstName, snapshot?.lastName].filter(Boolean)
  return parts.join(' ').trim()
}

export function buildCommerceInvoicePublicUrl(accessToken: string): string {
  const base = getEnv().SERVER_URL.replace(/\/$/, '')
  const token = accessToken.trim()
  return `${base}${ACADEMY_API_BASE}/invoices/${encodeURIComponent(token)}`
}

export function buildCommerceInvoiceDownloadUrl(accessToken: string): string {
  return `${buildCommerceInvoicePublicUrl(accessToken)}?download=pdf`
}

export function formatCommerceInvoiceNumber(orderId: number, issuedAt: Date): string {
  const day = issuedAt.toISOString().slice(0, 10).replace(/-/g, '')
  return `INV-${day}-${orderId}`
}

export type EnsureCommerceInvoiceResult =
  | { outcome: 'issued'; invoiceId: number; invoiceNumber: string }
  | { outcome: 'already_issued'; invoiceId: number; invoiceNumber: string }
  | { outcome: 'skipped'; reason: 'order_not_found' | 'not_settled' | 'invalid_totals' }

/**
 * Idempotent: one invoice per settled order; enqueues invoice_email via notification outbox only.
 */
export async function ensureCommerceInvoiceAfterSettlement(
  payload: Payload,
  orderReference: string,
  options?: { enqueueEmail?: boolean },
): Promise<EnsureCommerceInvoiceResult> {
  const rows = await payload.find({
    collection: ORDERS_COLLECTION,
    where: { orderReference: { equals: orderReference } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const order = rows.docs[0]
  if (!order) return { outcome: 'skipped', reason: 'order_not_found' }

  const paymentState = await resolveStudentOrderPaymentState(payload, order)
  if (!paymentState.paymentSettled) return { outcome: 'skipped', reason: 'not_settled' }

  const totalMinor = order.totalMinor
  const currency = order.currency
  if (typeof totalMinor !== 'number' || !currency || !isDisplayCurrency(currency)) {
    return { outcome: 'skipped', reason: 'invalid_totals' }
  }

  const existing = await payload.find({
    collection: COMMERCE_INVOICES_COLLECTION,
    where: { order: { equals: order.id } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const snapshot = order.customerSnapshot as CustomerSnapshot | undefined
  const customerEmail = snapshot?.email?.trim().toLowerCase() ?? ''
  const customerName = customerDisplayName(snapshot) || customerEmail
  const locale =
    (snapshot as { checkoutLocale?: string } | undefined)?.checkoutLocale === 'en' ? 'en' : 'ar'

  let invoice = existing.docs[0]
  let invoiceNumber = invoice?.invoiceNumber
  let accessToken = invoice?.accessToken

  if (!invoice) {
    const issuedAt = order.paidAt ? new Date(order.paidAt) : new Date()
    invoiceNumber = formatCommerceInvoiceNumber(order.id, issuedAt)
    accessToken = randomBytes(24).toString('hex')
    try {
      invoice = await payload.create({
        collection: COMMERCE_INVOICES_COLLECTION,
        data: {
          invoiceNumber,
          order: order.id,
          accessToken,
          customerEmail,
          customerName,
          amountMinor: totalMinor,
          currency: currency as DisplayCurrency,
          issuedAt: issuedAt.toISOString(),
        },
        overrideAccess: true,
        context: { commerceSystem: true },
      })
    } catch {
      const raced = await payload.find({
        collection: COMMERCE_INVOICES_COLLECTION,
        where: { order: { equals: order.id } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
      invoice = raced.docs[0]
      if (!invoice) throw new Error('commerce_invoice_create_failed')
    }
  }

  const invoiceUrl = buildCommerceInvoiceDownloadUrl(accessToken ?? invoice.accessToken ?? '')
  const courseOrder = order.items?.[0]?.productType === 'online_course'
  const shouldEmail = options?.enqueueEmail ?? !courseOrder
  if (shouldEmail && customerEmail && invoiceUrl) {
    const regId =
      typeof order.registrationRequest === 'object' && order.registrationRequest
        ? order.registrationRequest.id
        : typeof order.registrationRequest === 'number'
          ? order.registrationRequest
          : null
    let registrationExtras: {
      isRegistrationOrder?: boolean
      registrationRequestReference?: string
      productTitle?: string
      packageLabel?: string
    } = {}
    if (regId) {
      const regDoc = await payload.findByID({
        collection: REGISTRATION_REQUESTS_COLLECTION,
        id: regId,
        depth: 0,
        overrideAccess: true,
      })
      if (regDoc) {
        const snap = regDoc.serviceSnapshot as { title?: string } | null
        const pkg = parseSelectedPackageFromNotes(regDoc.customerNotes)
        registrationExtras = {
          isRegistrationOrder: true,
          registrationRequestReference: regDoc.requestReference,
          productTitle: order.items?.[0]?.titleSnapshot ?? snap?.title,
          packageLabel: pkg.packageLabel,
        }
      }
    }
    await enqueueInvoiceEmail(payload, {
      orderReference,
      recipient: customerEmail,
      locale,
      customerName,
      invoiceUrl,
      invoiceNumber: invoice.invoiceNumber,
      amountMinor: totalMinor,
      currency: currency as DisplayCurrency,
      issuedAt: invoice.issuedAt,
      ...registrationExtras,
    })
  }

  const outcome = existing.docs[0] ? 'already_issued' : 'issued'
  return {
    outcome,
    invoiceId: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
  }
}
