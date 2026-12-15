import type { Payload } from 'payload'

import type { CatalogLocale } from '@/lib/catalog-dto'
import { resolveGiftCoverImage, type PublicImageRef } from '@/lib/static-marketing-assets'
import { GIFT_PRODUCTS_COLLECTION } from '@/lib/constants'
import { formatMinorDisplay } from '@/lib/money-minor'
import type { GiftProduct } from '@/payload-types'
import { getConfiguredPaymentProvider } from '@/services/payment-provider'

export type GiftProductPublicDto = {
  slug: string
  giftType: string
  modalProgramValue: string | null
  title: string
  description: string | null
  fulfillmentMode: string
  relatedCourseSlug: string | null
  coverImage: PublicImageRef
  displayPrices: {
    currency: string
    amountMinor: number
    displayAmount: string
    purchasable: boolean
  }[]
  status: string
  commercialReady: boolean
  checkoutAvailable: boolean
  sortOrder: number
}

export function mapGiftProductDto(row: GiftProduct, locale: CatalogLocale): GiftProductPublicDto {
  const prices = (row.pricing || []).map((p) => ({
    currency: p.currency,
    amountMinor: p.amountMinor,
    displayAmount: formatMinorDisplay(p.amountMinor, p.currency),
    purchasable: p.purchasable === true && row.availability?.commercialReady === true,
  }))

  const course =
    row.relatedCourse && typeof row.relatedCourse === 'object' ? row.relatedCourse.slug : null

  const purchasable = prices.some((p) => p.purchasable)

  return {
    slug: row.slug,
    giftType: row.giftType,
    modalProgramValue: row.modalProgramValue ?? null,
    title: row.title,
    description: row.description ?? null,
    fulfillmentMode: row.fulfillmentMode,
    relatedCourseSlug: course,
    coverImage: resolveGiftCoverImage(row.slug, course, row.title),
    displayPrices: prices,
    status: row.status,
    commercialReady: row.availability?.commercialReady === true,
    checkoutAvailable: purchasable && getConfiguredPaymentProvider() !== 'unconfigured',
    sortOrder: row.sortOrder ?? 0,
  }
}

export async function listPublicGiftProducts(payload: Payload, locale: CatalogLocale) {
  const found = await payload.find({
    collection: GIFT_PRODUCTS_COLLECTION,
    locale,
    fallbackLocale: locale === 'ar' ? 'en' : 'ar',
    where: { status: { equals: 'published' } },
    sort: 'sortOrder',
    limit: 20,
    depth: 1,
    overrideAccess: true,
  })

  return (found.docs as GiftProduct[])
    .filter((row) => row.availability?.publicListing !== false)
    .map((row) => mapGiftProductDto(row, locale))
}

export async function getPublicGiftProduct(payload: Payload, slug: string, locale: CatalogLocale) {
  const found = await payload.find({
    collection: GIFT_PRODUCTS_COLLECTION,
    locale,
    fallbackLocale: locale === 'ar' ? 'en' : 'ar',
    where: {
      and: [{ slug: { equals: slug.toLowerCase() } }, { status: { equals: 'published' } }],
    },
    limit: 1,
    depth: 1,
    overrideAccess: true,
  })
  const row = found.docs[0] as GiftProduct | undefined
  if (!row) return null
  return mapGiftProductDto(row, locale)
}