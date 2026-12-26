import type { Payload } from 'payload'

import { REGISTRATION_REQUESTS_COLLECTION } from '@/lib/constants'
import type { CatalogLocale } from '@/lib/catalog-dto'
import type { DisplayCurrency } from '@/lib/catalog-currency'
import { assertIntegerMinor } from '@/lib/money-minor'
import {
  catalogPackagePriceMinor,
  resolveRegistrationPackageSlug,
} from '@/lib/registration-package-catalog'
import type { RegistrationServiceKind, ServicePricingMode } from '@/lib/registration-constants'
import { assertPrivateLessonApprovedPriceMinor } from '@/lib/private-lesson-price'
import { withPgTransaction } from '@/lib/pg-pool'
import { promoCodesGloballyDisabled } from '@/lib/promo-system-guard'
import type { Order, RegistrationRequest } from '@/payload-types'
import {
  resolveRegistrationService,
  type ResolvedRegistrationService,
} from '@/services/registration-catalog'
import {
  mapPromoCommerceError,
  readRegistrationPromoCode,
  resolveRegistrationPromoPricing,
} from '@/services/promo-registration'
import { RegistrationPaymentError } from '@/services/registration-payment'

export type ResolvedRegistrationCharge = {
  subtotalMinor: number
  discountMinor: number
  totalMinor: number
  currency: DisplayCurrency
  service: ResolvedRegistrationService
  packageSlug?: string
}

export function resolvePackageCatalogPriceMinor(packageSlug: string | undefined): number | null {
  return catalogPackagePriceMinor(packageSlug)
}

/**
 * Staff OS inputs final price in ILS (major). Converts to integer minor (agorot).
 */
export function parseStaffIlsMajorToMinor(major: number): number {
  if (!Number.isFinite(major) || major <= 0) {
    throw new RegistrationPaymentError('Invalid price.', 'price_invalid', 400)
  }
  const minor = Math.round(major * 100)
  return assertPrivateLessonApprovedPriceMinor(minor)
}

export async function resolveAuthoritativeRegistrationCharge(
  payload: Payload,
  doc: RegistrationRequest,
  locale: CatalogLocale,
  staffPriceMinor?: number,
): Promise<ResolvedRegistrationCharge> {
  const snap = doc.serviceSnapshot as {
    slug?: string
    pricingMode?: ServicePricingMode
  } | null
  const kind = doc.serviceKind as RegistrationServiceKind
  const slug = snap?.slug ?? ''
  const service = await resolveRegistrationService(payload, kind, slug, locale)
  const packageSlug = resolveRegistrationPackageSlug(doc)
  const catalogPackageMinor = resolvePackageCatalogPriceMinor(packageSlug)

  const pricingMode = (snap?.pricingMode ?? service.pricingMode) as ServicePricingMode
  const currency = (service.currency ?? 'ILS') as DisplayCurrency

  let subtotalMinor: number

  if (catalogPackageMinor != null) {
    subtotalMinor = catalogPackageMinor
    if (
      staffPriceMinor != null &&
      assertIntegerMinor(staffPriceMinor, 'staffPriceMinor') !== catalogPackageMinor
    ) {
      throw new RegistrationPaymentError(
        'Staff price does not match the catalog price for the selected package.',
        'price_catalog_mismatch',
        409,
      )
    }
  } else if (pricingMode === 'fixed' && service.defaultPriceMinor != null && service.defaultPriceMinor > 0) {
    subtotalMinor = service.defaultPriceMinor
    if (
      staffPriceMinor != null &&
      assertIntegerMinor(staffPriceMinor, 'staffPriceMinor') !== service.defaultPriceMinor
    ) {
      throw new RegistrationPaymentError(
        'Staff price does not match the configured service price.',
        'price_catalog_mismatch',
        409,
      )
    }
  } else {
    if (staffPriceMinor == null) {
      throw new RegistrationPaymentError('Staff must set a price before payment.', 'price_required')
    }
    subtotalMinor = assertPrivateLessonApprovedPriceMinor(staffPriceMinor)
    if (subtotalMinor < 1_000) {
      throw new RegistrationPaymentError(
        'Price too low — enter the amount in ILS (e.g. 290 for ₪290).',
        'price_suspiciously_low',
        400,
      )
    }
  }

  assertIntegerMinor(subtotalMinor, 'subtotalMinor')

  let discountMinor = 0
  let totalMinor = subtotalMinor
  const promoCode = readRegistrationPromoCode(doc)
  if (promoCode) {
    const pricing = await withPgTransaction((client) =>
      resolveRegistrationPromoPricing(client, doc, slug, currency, subtotalMinor),
    ).catch((err: unknown) => {
      mapPromoCommerceError(err)
    })
    discountMinor = pricing.discountMinor
    totalMinor = pricing.totalMinor
  }

  assertIntegerMinor(discountMinor, 'discountMinor')
  assertIntegerMinor(totalMinor, 'totalMinor')

  return {
    subtotalMinor,
    discountMinor,
    totalMinor,
    currency,
    service,
    packageSlug,
  }
}

export function assertOrderMatchesAuthoritativeCharge(
  order: {
    subtotalMinor?: number | null
    discountMinor?: number | null
    totalMinor?: number | null
    currency?: string | null
  },
  charge: ResolvedRegistrationCharge,
): void {
  if (order.subtotalMinor !== charge.subtotalMinor) {
    throw new RegistrationPaymentError('Order subtotal mismatch.', 'order_snapshot_mismatch', 409)
  }
  if ((order.discountMinor ?? 0) !== charge.discountMinor) {
    throw new RegistrationPaymentError('Order discount mismatch.', 'order_snapshot_mismatch', 409)
  }
  if (promoCodesGloballyDisabled() && (order.discountMinor ?? 0) !== 0) {
    throw new RegistrationPaymentError('Discounts are disabled.', 'discount_not_allowed', 409)
  }
  if (order.totalMinor !== charge.totalMinor) {
    throw new RegistrationPaymentError('Order total mismatch.', 'order_snapshot_mismatch', 409)
  }
  if (order.currency && order.currency !== charge.currency) {
    throw new RegistrationPaymentError('Order currency mismatch.', 'order_snapshot_mismatch', 409)
  }
}

/**
 * Fail-closed guard for registration-linked orders: blocks Hyp checkout attach and VERIFY settlement
 * when totals do not match authoritative pricing (e.g. staff entered agorot as ILS).
 */
export async function assertRegistrationOrderPaymentIntegrity(
  payload: Payload,
  order: Order,
  locale: CatalogLocale = 'ar',
): Promise<void> {
  const rel = order.registrationRequest
  if (rel == null) return

  const requestId = typeof rel === 'number' ? rel : rel.id
  const doc = await payload.findByID({
    collection: REGISTRATION_REQUESTS_COLLECTION,
    id: requestId,
    overrideAccess: true,
  })

  const packageSlug = resolveRegistrationPackageSlug(doc)
  const staffFromSnapshot =
    typeof doc.approvalSnapshot?.finalPriceMinor === 'number'
      ? doc.approvalSnapshot.finalPriceMinor
      : undefined
  const staffPrice =
    packageSlug != null
      ? undefined
      : staffFromSnapshot != null && staffFromSnapshot >= 1_000
        ? staffFromSnapshot
        : undefined

  const charge = await resolveAuthoritativeRegistrationCharge(
    payload,
    doc,
    locale,
    staffPrice,
  )
  assertOrderMatchesAuthoritativeCharge(order, charge)
}