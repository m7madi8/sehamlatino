import type { Payload } from 'payload'

import type { DisplayCurrency } from '@/lib/catalog-currency'
import { GIFT_PRODUCTS_COLLECTION } from '@/lib/constants'
import { CommerceError } from '@/services/commerce-errors'
import { assertPaymentProviderAvailable } from '@/services/payment-provider'
import type { Student } from '@/payload-types'

export async function assertGiftCheckoutEligibility(
  payload: Payload,
  giftSlug: string,
  currency: DisplayCurrency,
) {
  const products = await payload.find({
    collection: GIFT_PRODUCTS_COLLECTION,
    where: { slug: { equals: giftSlug.toLowerCase() } },
    limit: 1,
    overrideAccess: true,
  })
  const product = products.docs[0]
  if (!product || product.status !== 'published') {
    throw new CommerceError('Gift product not found.', 'not_found', 404)
  }
  if (product.availability?.commercialReady !== true) {
    throw new CommerceError('This gift is not available for purchase yet.', 'commerce_not_ready', 403)
  }
  const price = (product.pricing || []).find((p) => p.currency === currency)
  if (!price?.purchasable) {
    throw new CommerceError('This gift cannot be purchased in the selected currency.', 'commerce_not_ready', 403)
  }

  try {
    assertPaymentProviderAvailable()
  } catch {
    throw new CommerceError(
      'Gift checkout is not enabled until payment verification is configured.',
      'payment_provider_unavailable',
      503,
    )
  }

  throw new CommerceError(
    'Gift checkout is not enabled in this release.',
    'gift_checkout_disabled',
    503,
  )
}

export type GiftCheckoutBody = {
  giftSlug: string
  currency: DisplayCurrency
  recipientName?: string
  recipientEmail?: string
  giftMessage?: string
}

export async function createGiftCheckout(
  payload: Payload,
  student: Student,
  body: GiftCheckoutBody,
) {
  await assertGiftCheckoutEligibility(payload, body.giftSlug, body.currency)
  return { ok: false }
}