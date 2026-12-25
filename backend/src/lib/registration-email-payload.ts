import type { Payload } from 'payload'

import { promoCodesGloballyDisabled } from '@/lib/promo-system-guard'

import type { DisplayCurrency } from '@/lib/catalog-currency'
import { ORDERS_COLLECTION } from '@/lib/constants'
import type { RegistrationRequest } from '@/payload-types'

export function parseSelectedPackageFromNotes(customerNotes?: string | null): {
  packageLabel?: string
  packageSlug?: string
} {
  const notes = String(customerNotes ?? '').trim()
  if (!notes) return {}
  const ar = notes.match(/الرزمة المختارة:\s*([^\n\[]+)/)
  const en = notes.match(/Selected package:\s*([^\n\[]+)/)
  const label = (ar?.[1] ?? en?.[1])?.trim()
  const slugMatch = notes.match(/\[([^\]\s]+)\]/)
  return {
    packageLabel: label || undefined,
    packageSlug: slugMatch?.[1]?.trim() || undefined,
  }
}

type ServiceSnapshot = {
  title?: string
  slug?: string
  kind?: string
}

export async function buildRegistrationPaymentLinkSummary(
  payload: Payload,
  doc: RegistrationRequest,
  payment: {
    checkoutUrl: string
    orderReference: string
    totalMinor: number
    discountMinor: number
    subtotalMinor: number
    currency: DisplayCurrency
  },
  extra?: { agreementDetails?: string; isReminder?: boolean },
): Promise<Record<string, unknown>> {
  const snap = doc.serviceSnapshot as ServiceSnapshot | null
  const pkg = parseSelectedPackageFromNotes(doc.customerNotes)

  const orders = await payload.find({
    collection: ORDERS_COLLECTION,
    where: { orderReference: { equals: payment.orderReference } },
    limit: 1,
    depth: 1,
    overrideAccess: true,
  })
  const order = orders.docs[0]
  const line = order?.items?.[0]
  const lineTitle = line?.titleSnapshot?.trim()
  const pricing = order?.pricingSnapshot as {
    promoCode?: string
    discountPercent?: number
  } | null

  const promoCode = promoCodesGloballyDisabled()
    ? undefined
    : doc.promoCode?.trim() || pricing?.promoCode?.trim() || undefined
  const subtotalMinor =
    typeof order?.subtotalMinor === 'number' ? order.subtotalMinor : payment.subtotalMinor
  const discountMinor =
    typeof order?.discountMinor === 'number' ? order.discountMinor : payment.discountMinor
  const totalMinor = typeof order?.totalMinor === 'number' ? order.totalMinor : payment.totalMinor

  return {
    requestId: doc.id,
    requestReference: doc.requestReference,
    fullName: doc.fullName,
    serviceTitle: snap?.title ?? lineTitle ?? 'Seham Latino',
    serviceSlug: snap?.slug,
    lineItemTitle: lineTitle,
    packageLabel: pkg.packageLabel,
    packageSlug: pkg.packageSlug,
    subtotalMinor,
    discountMinor,
    totalMinor,
    finalPriceMinor: totalMinor,
    currency: payment.currency,
    promoCode,
    orderReference: payment.orderReference,
    paymentUrl: payment.checkoutUrl,
    agreementDetails: extra?.agreementDetails,
    isReminder: extra?.isReminder === true,
  }
}

export function buildRegistrationReceivedSummary(
  doc: RegistrationRequest,
  serviceTitle: string,
): Record<string, unknown> {
  const snap = doc.serviceSnapshot as ServiceSnapshot | null
  const pkg = parseSelectedPackageFromNotes(doc.customerNotes)
  return {
    requestId: doc.id,
    requestReference: doc.requestReference,
    fullName: doc.fullName,
    serviceTitle: serviceTitle || snap?.title,
    lineItemTitle: serviceTitle || snap?.title,
    packageLabel: pkg.packageLabel,
    packageSlug: pkg.packageSlug,
  }
}
