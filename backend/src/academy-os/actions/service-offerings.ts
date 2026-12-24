'use server'

import { withStaffPayload } from '@/academy-os/actions/staff'
import { safeRevalidate } from '@/academy-os/lib/revalidate'
import type { AudienceEligibility } from '@/lib/audience-eligibility'
import { SERVICE_OFFERINGS_COLLECTION } from '@/lib/constants'
import type { ServiceOfferingKind, ServiceOfferingStatus, ServicePricingMode } from '@/lib/registration-constants'
import type { DisplayCurrency } from '@/lib/catalog-currency'

export type ServiceOfferingEditorInput = {
  slug: string
  kind: ServiceOfferingKind
  status: ServiceOfferingStatus
  sortOrder: number
  audienceEligibility: AudienceEligibility
  pricingMode: ServicePricingMode
  defaultPriceMinor?: number | null
  currency?: DisplayCurrency | null
  titleAr: string
  titleEn: string
  descriptionAr?: string
  descriptionEn?: string
}

export async function saveServiceOffering(id: number | null, input: ServiceOfferingEditorInput) {
  return withStaffPayload(async ({ payload }) => {
    if (!input.slug.trim()) throw new Error('Slug is required.')
    if (!input.titleAr.trim()) throw new Error('Arabic title is required.')

    const base = {
      slug: input.slug.trim(),
      kind: input.kind,
      status: input.status,
      sortOrder: input.sortOrder,
      audienceEligibility: input.audienceEligibility,
      pricingMode: input.pricingMode,
      defaultPriceMinor: input.defaultPriceMinor ?? undefined,
      currency: input.currency ?? undefined,
    }

    let offeringId = id
    if (!offeringId) {
      const created = await payload.create({
        collection: SERVICE_OFFERINGS_COLLECTION,
        data: {
          ...base,
          title: input.titleAr.trim(),
          description: input.descriptionAr?.trim() || undefined,
        },
        locale: 'ar',
        overrideAccess: true,
      })
      offeringId = created.id as number
    } else {
      await payload.update({
        collection: SERVICE_OFFERINGS_COLLECTION,
        id: offeringId,
        data: {
          ...base,
          title: input.titleAr.trim(),
          description: input.descriptionAr?.trim() || undefined,
        },
        locale: 'ar',
        overrideAccess: true,
      })
    }

    await payload.update({
      collection: SERVICE_OFFERINGS_COLLECTION,
      id: offeringId,
      locale: 'en',
      data: {
        title: input.titleEn.trim() || input.titleAr.trim(),
        description: input.descriptionEn?.trim() || undefined,
      },
      overrideAccess: true,
    })

    safeRevalidate('/os/service-offerings')
    return { ok: true as const, id: offeringId }
  })
}