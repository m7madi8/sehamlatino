import type { PoolClient } from 'pg'
import type { Payload } from 'payload'

import type { DisplayCurrency } from '@/lib/catalog-currency'
import { normalizePromoCode } from '@/lib/promo-code'
import { resolvePromoCheckoutAmounts } from '@/lib/promo-discount'
import { assertIntegerMinor } from '@/lib/money-minor'
import type { RegistrationRequest } from '@/payload-types'
import { CommerceError } from '@/services/commerce-errors'
import {
  assertPromoQuota,
  assertPromoUsableForPaidService,
  insertPromoRedemption,
  lockPromoByCode,
  type PromoRowEligibility,
} from '@/services/promo-eligibility'
import { promoCodesGloballyDisabled } from '@/lib/promo-system-guard'
import { RegistrationPaymentError } from '@/services/registration-payment'

export type RegistrationPromoPricing = {
  subtotalMinor: number
  discountMinor: number
  totalMinor: number
  promo: PromoRowEligibility | null
  amountsMeta: ReturnType<typeof resolvePromoCheckoutAmounts> | null
}

export function readRegistrationPromoCode(doc: RegistrationRequest): string {
  if (promoCodesGloballyDisabled()) return ''
  const raw = doc.promoCode
  return normalizePromoCode(String(raw ?? ''))
}

export function resolveStudentIdForPromo(doc: RegistrationRequest): number | null {
  const linked =
    typeof doc.linkedStudent === 'object' && doc.linkedStudent
      ? doc.linkedStudent.id
      : typeof doc.linkedStudent === 'number'
        ? doc.linkedStudent
        : null
  return linked ?? null
}

export async function resolveRegistrationPromoPricing(
  client: PoolClient,
  doc: RegistrationRequest,
  serviceSlug: string,
  currency: DisplayCurrency,
  subtotalMinor: number,
): Promise<RegistrationPromoPricing> {
  const subtotal = assertIntegerMinor(subtotalMinor, 'subtotalMinor')
  if (promoCodesGloballyDisabled()) {
    return {
      subtotalMinor: subtotal,
      discountMinor: 0,
      totalMinor: subtotal,
      promo: null,
      amountsMeta: null,
    }
  }
  const code = readRegistrationPromoCode(doc)
  if (!code) {
    return {
      subtotalMinor: subtotal,
      discountMinor: 0,
      totalMinor: subtotal,
      promo: null,
      amountsMeta: null,
    }
  }

  const promo = await lockPromoByCode(client, code)
  if (!promo) {
    throw new RegistrationPaymentError('Invalid promo code.', 'promo_invalid', 400)
  }
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', [
    'promo-redeem',
    String(promo.id),
  ])
  assertPromoUsableForPaidService(promo, serviceSlug)
  const studentId = resolveStudentIdForPromo(doc)
  if (studentId != null) {
    await assertPromoQuota(client, promo, studentId)
  }
  const amounts = resolvePromoCheckoutAmounts(promo, currency, subtotal)
  return {
    subtotalMinor: subtotal,
    discountMinor: amounts.discountMinor,
    totalMinor: amounts.totalMinor,
    promo,
    amountsMeta: amounts,
  }
}

export async function assertRegistrationPromoAtSubmit(
  client: PoolClient,
  promoCode: string,
  serviceSlug: string,
  studentId: number | null,
): Promise<void> {
  const code = normalizePromoCode(promoCode)
  if (!code) return
  if (promoCodesGloballyDisabled()) {
    throw new CommerceError('Promo codes are temporarily unavailable.', 'promo_system_disabled', 403)
  }
  const promo = await lockPromoByCode(client, code)
  if (!promo) {
    throw new CommerceError('Invalid promo code.', 'promo_invalid', 400)
  }
  assertPromoUsableForPaidService(promo, serviceSlug)
  if (studentId != null) {
    await assertPromoQuota(client, promo, studentId)
  }
}

export async function recordRegistrationPromoRedemption(
  client: PoolClient,
  doc: RegistrationRequest,
  promo: PromoRowEligibility,
  orderId: number,
): Promise<void> {
  const studentId = resolveStudentIdForPromo(doc)
  await insertPromoRedemption(client, promo, studentId, orderId)
}

export function mapPromoCommerceError(err: unknown): never {
  if (err instanceof CommerceError) {
    throw new RegistrationPaymentError(err.message, err.code, err.status)
  }
  throw err
}