'use server'

import { withStaffPayload } from '@/academy-os/actions/staff'
import { safeRevalidate } from '@/academy-os/lib/revalidate'
import { COURSES_COLLECTION } from '@/lib/constants'
import type { AudienceEligibility } from '@/lib/audience-eligibility'
import type { DisplayCurrency } from '@/lib/catalog-currency'
import type { ServicePricingMode } from '@/lib/registration-constants'

export type CoursePriceInput = {
  currency: DisplayCurrency
  amountMinor: number
  enabled: boolean
}

export type CourseContentInput = {
  title: string
  subtitle?: string
  shortDescription?: string
  description?: string
}

export type CourseEditorInput = {
  slug: string
  level: 'beginner' | 'intermediate' | 'advanced'
  courseType: 'online_program' | 'combination'
  instructor?: string
  sortOrder: number
  featured: boolean
  pricing: CoursePriceInput[]
  accessDuration: {
    kind: 'calendar_months' | 'fixed_days' | 'lifetime'
    value?: number | null
  }
  status: 'draft' | 'coming_soon' | 'published' | 'archived'
  visibility: 'private' | 'public'
  purchasable: boolean
  audienceEligibility: AudienceEligibility
  registrationPricingMode: ServicePricingMode
  contentAr: CourseContentInput
  contentEn: CourseContentInput
}

function pricingForSave(pricing: CoursePriceInput[]) {
  return pricing.map((row) => ({
    currency: row.currency,
    amountMinor: Math.round(row.amountMinor),
    enabled: row.enabled,
    acceptedForPayment: false,
  }))
}

function baseCourseData(input: CourseEditorInput) {
  return {
    slug: input.slug,
    level: input.level,
    courseType: input.courseType,
    instructor: input.instructor ?? 'Seham Latino',
    sortOrder: input.sortOrder,
    featured: input.featured,
    pricing: pricingForSave(input.pricing),
    accessDuration: input.accessDuration,
    status: input.status,
    visibility: input.visibility,
    purchasable: input.purchasable,
    audienceEligibility: input.audienceEligibility,
    registrationPricingMode: input.registrationPricingMode,
  }
}

export async function saveCourse(courseId: number | null, input: CourseEditorInput) {
  return withStaffPayload(async ({ payload, user }) => {
    const base = baseCourseData(input)

    let id = courseId
    if (!id) {
      if (!input.contentAr.title.trim()) throw new Error('Arabic title is required.')
      const created = await payload.create({
        collection: COURSES_COLLECTION,
        data: {
          ...base,
          title: input.contentAr.title.trim(),
          subtitle: input.contentAr.subtitle?.trim() || undefined,
          shortDescription: input.contentAr.shortDescription?.trim() || undefined,
          description: input.contentAr.description?.trim() || undefined,
        },
        locale: 'ar',
        user,
        overrideAccess: false,
      })
      id = created.id
    }

    await payload.update({
      collection: COURSES_COLLECTION,
      id,
      data: base,
      user,
      overrideAccess: false,
    })

    await payload.update({
      collection: COURSES_COLLECTION,
      id,
      locale: 'ar',
      data: {
        title: input.contentAr.title.trim(),
        subtitle: input.contentAr.subtitle?.trim() || undefined,
        shortDescription: input.contentAr.shortDescription?.trim() || undefined,
        description: input.contentAr.description?.trim() || undefined,
      },
      user,
      overrideAccess: false,
    })

    const enTitle = input.contentEn.title.trim() || input.contentAr.title.trim()
    await payload.update({
      collection: COURSES_COLLECTION,
      id,
      locale: 'en',
      data: {
        title: enTitle,
        subtitle: input.contentEn.subtitle?.trim() || undefined,
        shortDescription: input.contentEn.shortDescription?.trim() || undefined,
        description: input.contentEn.description?.trim() || undefined,
      },
      user,
      overrideAccess: false,
    })

    safeRevalidate('/os/courses')
    safeRevalidate(`/os/courses/${id}/edit`)
    safeRevalidate(`/os/courses/${id}`)
    return { ok: true as const, id }
  })
}