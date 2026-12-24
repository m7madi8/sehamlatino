import type { Payload } from 'payload'

import type { CourseEditorInput } from '@/academy-os/actions/courses'
import { COURSES_COLLECTION, LESSONS_COLLECTION } from '@/lib/constants'
import type { AudienceEligibility } from '@/lib/audience-eligibility'
import { DISPLAY_CURRENCIES, type DisplayCurrency } from '@/lib/catalog-currency'
import type { ServicePricingMode } from '@/lib/registration-constants'

function defaultPricing(existing?: CourseEditorInput['pricing']): CourseEditorInput['pricing'] {
  const byCurrency = new Map((existing ?? []).map((p) => [p.currency, p]))
  return DISPLAY_CURRENCIES.map((currency) => {
    const row = byCurrency.get(currency)
    return {
      currency,
      amountMinor: row?.amountMinor ?? 0,
      enabled: row?.enabled ?? false,
    }
  })
}

export async function loadCourseEditorState(payload: Payload, courseId: number): Promise<CourseEditorInput> {
  const [ar, en] = await Promise.all([
    payload.findByID({ collection: COURSES_COLLECTION, id: courseId, depth: 1, locale: 'ar', overrideAccess: true }),
    payload.findByID({ collection: COURSES_COLLECTION, id: courseId, depth: 0, locale: 'en', overrideAccess: true }),
  ])

  return {
    slug: ar.slug,
    level: (ar.level ?? 'beginner') as CourseEditorInput['level'],
    courseType: (ar.courseType ?? 'online_program') as CourseEditorInput['courseType'],
    instructor: ar.instructor ?? 'Seham Latino',
    sortOrder: ar.sortOrder ?? 100,
    featured: ar.featured ?? false,
    pricing: defaultPricing(
      (ar.pricing ?? []).map((p) => ({
        currency: p.currency as DisplayCurrency,
        amountMinor: p.amountMinor,
        enabled: p.enabled ?? false,
      })),
    ),
    accessDuration: {
      kind: ar.accessDuration?.kind ?? 'calendar_months',
      value: ar.accessDuration?.value ?? 12,
    },
    status: ar.status,
    visibility: ar.visibility,
    purchasable: ar.purchasable ?? false,
    audienceEligibility: (ar.audienceEligibility as AudienceEligibility) ?? 'all',
    registrationPricingMode: (ar.registrationPricingMode as ServicePricingMode) ?? 'fixed',
    contentAr: {
      title: ar.title,
      subtitle: ar.subtitle ?? '',
      shortDescription: ar.shortDescription ?? '',
      description: ar.description ?? '',
    },
    contentEn: {
      title: en.title ?? '',
      subtitle: en.subtitle ?? '',
      shortDescription: en.shortDescription ?? '',
      description: en.description ?? '',
    },
  }
}

export function emptyCourseEditorInput(): CourseEditorInput {
  return {
    slug: '',
    level: 'beginner',
    courseType: 'online_program',
    instructor: 'Seham Latino',
    sortOrder: 100,
    featured: false,
    pricing: defaultPricing(),
    accessDuration: { kind: 'calendar_months', value: 12 },
    status: 'draft',
    visibility: 'private',
    purchasable: false,
    audienceEligibility: 'all',
    registrationPricingMode: 'fixed',
    contentAr: { title: '', subtitle: '', shortDescription: '', description: '' },
    contentEn: { title: '', subtitle: '', shortDescription: '', description: '' },
  }
}

export async function nextCourseSortOrder(payload: Payload): Promise<number> {
  const latest = await payload.find({
    collection: COURSES_COLLECTION,
    sort: '-sortOrder',
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const max = latest.docs[0]?.sortOrder ?? 100
  return max + 10
}

export async function listCourseLessons(payload: Payload, courseId: number) {
  return payload.find({
    collection: LESSONS_COLLECTION,
    where: { course: { equals: courseId } },
    sort: 'sortOrder',
    depth: 0,
    locale: 'ar',
    overrideAccess: true,
  })
}