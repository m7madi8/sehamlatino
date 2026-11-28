import type { Payload } from 'payload'

import type { CatalogLocale } from '@/lib/catalog-dto'
import { mediaPublicRef } from '@/lib/catalog-dto'
import { GIFT_PRODUCTS_COLLECTION } from '@/lib/constants'
import type { GiftProduct } from '@/payload-types'

export type GiftProductPublicDto = {
  slug: string
  giftType: string
  modalProgramValue: string | null
  title: string
  description: string | null
  fulfillmentMode: string
  relatedCourseSlug: string | null
  coverImage: ReturnType<typeof mediaPublicRef>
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

function formatMinor(amountMinor: number, currency: string): string {
  const major = amountMinor / 100
  if (currency === 'ILS') return `₪${Number.isInteger(major) ? major : major.toFixed(2)}`
  if (currency === 'USD') return `$${Number.isInteger(major) ? major : major.toFixed(2)}`
  return `${major.toFixed(2)} ${currency}`
}

export function mapGiftProductDto(row: GiftProduct, locale: CatalogLocale): GiftProductPublicDto {
  const prices = (row.pricing || []).map((p) => ({
    currency: p.currency,
    amountMinor: p.amountMinor,
    displayAmount: formatMinor(p.amountMinor, p.currency),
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
    coverImage: mediaPublicRef(row.coverImage),
    displayPrices: prices,
    status: row.status,
    commercialReady: row.availability?.commercialReady === true,
    checkoutAvailable: false,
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