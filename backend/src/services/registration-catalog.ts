import type { Payload } from 'payload'

import type { AudienceEligibility } from '@/lib/audience-eligibility'
import { checkAudienceEligibility, type ApplicantGender, type EligibilityCheckResult } from '@/lib/audience-eligibility'
import type { CatalogLocale } from '@/lib/catalog-dto'
import { pickLocalized } from '@/lib/catalog-dto'
import type { DisplayCurrency } from '@/lib/catalog-currency'
import { isDisplayCurrency } from '@/lib/catalog-currency'
import {
  COURSES_COLLECTION,
  PRIVATE_LESSON_OFFERINGS_COLLECTION,
  SERVICE_OFFERINGS_COLLECTION,
} from '@/lib/constants'
import type {
  RegistrationServiceKind,
  ServicePricingMode,
} from '@/lib/registration-constants'

export type ResolvedRegistrationService = {
  kind: RegistrationServiceKind
  slug: string
  title: string
  audienceEligibility: AudienceEligibility
  pricingMode: ServicePricingMode
  defaultPriceMinor: number | null
  currency: DisplayCurrency | null
  courseId?: number
  privateLessonOfferingId?: number
  studioOfferingId?: number
  purchasable?: boolean
}

export class RegistrationCatalogError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status = 404,
  ) {
    super(message)
  }
}

function pickTitle(record: Record<string, unknown>, locale: CatalogLocale, fallback: string): string {
  return pickLocalized(record, locale, 'title') ?? fallback
}

export async function resolveRegistrationService(
  payload: Payload,
  kind: RegistrationServiceKind,
  slug: string,
  locale: CatalogLocale,
): Promise<ResolvedRegistrationService> {
  const normalizedSlug = slug.trim()
  if (!normalizedSlug) {
    throw new RegistrationCatalogError('Service slug required.', 'validation_error', 400)
  }

  if (kind === 'online_course') {
    const found = await payload.find({
      collection: COURSES_COLLECTION,
      where: {
        and: [
          { slug: { equals: normalizedSlug } },
          { status: { equals: 'published' } },
          { purchasable: { equals: true } },
        ],
      },
      limit: 1,
      locale,
      fallbackLocale: 'ar',
      overrideAccess: true,
    })
    const course = found.docs[0]
    if (!course) throw new RegistrationCatalogError('Course not available.', 'service_not_found')

    const pricing = (course.pricing ?? []) as Array<{ currency?: string; amountMinor?: number }>
    const ils = pricing.find((p) => p.currency === 'ILS') ?? pricing[0]
    const currency = ils?.currency && isDisplayCurrency(ils.currency) ? ils.currency : null
    const defaultPriceMinor = typeof ils?.amountMinor === 'number' ? ils.amountMinor : null

    return {
      kind,
      slug: course.slug,
      title: pickTitle(course as unknown as Record<string, unknown>, locale, course.slug),
      audienceEligibility: (course.audienceEligibility as AudienceEligibility) ?? 'all',
      pricingMode: (course.registrationPricingMode as ServicePricingMode) ?? 'fixed',
      defaultPriceMinor,
      currency,
      courseId: course.id,
      purchasable: true,
    }
  }

  if (kind === 'private_lesson_offering') {
    const found = await payload.find({
      collection: PRIVATE_LESSON_OFFERINGS_COLLECTION,
      where: {
        and: [{ slug: { equals: normalizedSlug } }, { status: { equals: 'published' } }],
      },
      limit: 1,
      locale,
      fallbackLocale: 'ar',
      overrideAccess: true,
    })
    const offering = found.docs[0]
    if (!offering) throw new RegistrationCatalogError('Offering not available.', 'service_not_found')

    const currency =
      offering.currency && isDisplayCurrency(offering.currency) ? offering.currency : null

    return {
      kind,
      slug: offering.slug,
      title: pickTitle(offering as unknown as Record<string, unknown>, locale, offering.slug),
      audienceEligibility: (offering.audienceEligibility as AudienceEligibility) ?? 'all',
      pricingMode: (offering.pricingMode as ServicePricingMode) ?? 'quote_required',
      defaultPriceMinor:
        typeof offering.defaultPriceMinor === 'number' ? offering.defaultPriceMinor : null,
      currency,
      privateLessonOfferingId: offering.id,
    }
  }

  const found = await payload.find({
    collection: SERVICE_OFFERINGS_COLLECTION,
    where: {
      and: [{ slug: { equals: normalizedSlug } }, { status: { equals: 'published' } }],
    },
    limit: 1,
    locale,
    fallbackLocale: 'ar',
    overrideAccess: true,
  })
  const studio = found.docs[0]
  if (!studio) throw new RegistrationCatalogError('Service not available.', 'service_not_found')

  const currency = studio.currency && isDisplayCurrency(studio.currency) ? studio.currency : null

  return {
    kind: 'studio_offering',
    slug: studio.slug,
    title: pickTitle(studio as unknown as Record<string, unknown>, locale, studio.slug),
    audienceEligibility: (studio.audienceEligibility as AudienceEligibility) ?? 'all',
    pricingMode: (studio.pricingMode as ServicePricingMode) ?? 'quote_required',
    defaultPriceMinor: typeof studio.defaultPriceMinor === 'number' ? studio.defaultPriceMinor : null,
    currency,
    studioOfferingId: studio.id,
  }
}

export function assertApplicantEligible(
  service: ResolvedRegistrationService,
  gender: ApplicantGender,
): EligibilityCheckResult {
  return checkAudienceEligibility(service.audienceEligibility, gender)
}