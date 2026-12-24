import type { Payload } from 'payload'

import type { CatalogLocale } from '@/lib/catalog-dto'
import { pickLocalized } from '@/lib/catalog-dto'
import { isDisplayCurrency, serializePublicPrice } from '@/lib/catalog-currency'
import type { ServicePricingMode } from '@/lib/registration-constants'
import {
  PRIVATE_LESSON_OFFERINGS_COLLECTION,
  type PrivateLessonOfferingStatus,
} from '@/lib/private-lesson-constants'

import type { AudienceEligibility } from '@/lib/audience-eligibility'

export type PublicPrivateLessonOffering = {
  slug: string
  title: string
  description?: string
  sessionCount: number
  audienceEligibility: AudienceEligibility
  pricingMode: ServicePricingMode
  displayPrice: {
    currency: string
    amountMinor: number
    displayAmount: string
  } | null
}

export async function listPublishedPrivateLessonOfferings(
  payload: Payload,
  locale: CatalogLocale,
): Promise<PublicPrivateLessonOffering[]> {
  const rows = await payload.find({
    collection: PRIVATE_LESSON_OFFERINGS_COLLECTION,
    where: { status: { equals: 'published' satisfies PrivateLessonOfferingStatus } },
    sort: 'sortOrder',
    limit: 50,
    locale,
    fallbackLocale: 'ar',
    overrideAccess: true,
    depth: 0,
  })

  return rows.docs.map((doc) => {
    const title =
      pickLocalized(doc as unknown as Record<string, unknown>, locale, 'title') ??
      (typeof doc.title === 'string' ? doc.title : doc.slug)
    const description =
      pickLocalized(doc as unknown as Record<string, unknown>, locale, 'description') ||
      (typeof doc.description === 'string' ? doc.description : undefined)
    const pricingMode = (doc.pricingMode as ServicePricingMode) ?? 'quote_required'
    const currency =
      doc.currency && isDisplayCurrency(doc.currency) ? doc.currency : null
    const displayPrice =
      pricingMode === 'fixed' &&
      currency &&
      typeof doc.defaultPriceMinor === 'number' &&
      doc.defaultPriceMinor > 0
        ? serializePublicPrice({
            currency,
            amountMinor: doc.defaultPriceMinor,
            enabled: true,
            acceptedForPayment: true,
          })
        : null

    return {
      slug: doc.slug,
      title,
      description,
      sessionCount: doc.sessionCount,
      audienceEligibility: (doc.audienceEligibility as AudienceEligibility) ?? 'all',
      pricingMode,
      displayPrice,
    }
  })
}