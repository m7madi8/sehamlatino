import type { Course, Lesson } from '@/payload-types'

import { serializeAccessDuration } from '@/lib/catalog-access-duration'
import { serializePublicPrice, type CoursePriceRow } from '@/lib/catalog-currency'
import type { CourseDurationSummary } from '@/lib/course-duration'
import { PUBLIC_CATALOG_STATUSES } from '@/lib/constants'
import { isLessonAssetPlayable } from '@/lib/lesson-asset-readiness'
import {
  resolveCourseCoverImage,
  resolveLessonThumbnail,
  type PublicImageRef,
} from '@/lib/static-marketing-assets'

export type CatalogLocale = 'ar' | 'en'

export function pickLocalized<T extends Record<string, unknown>>(
  doc: T,
  locale: CatalogLocale,
  field: keyof T,
): string | undefined {
  const value = doc[field as string]
  if (typeof value === 'string') return value
  if (value && typeof value === 'object' && locale in (value as Record<string, string>)) {
    return (value as Record<string, string>)[locale]
  }
  return undefined
}

export function courseCoverForCatalog(course: Pick<Course, 'slug' | 'title'>): PublicImageRef {
  return resolveCourseCoverImage(course.slug, course.title)
}

export function coursePurchasable(course: Course): boolean {
  if (course.status !== 'published') return false
  if (course.purchasable !== true) return false
  return true
}

export function isPublicCatalogCourse(course: Course): boolean {
  return course.visibility === 'public' && PUBLIC_CATALOG_STATUSES.includes(course.status as 'published' | 'coming_soon')
}

export function toPublicCourseListItem(args: {
  course: Course
  locale: CatalogLocale
  duration: CourseDurationSummary
}) {
  const { course, locale, duration } = args
  const { lessonCount, totalDurationSeconds, durationCompleteness } = duration
  const pricing = (course.pricing ?? []) as CoursePriceRow[]
  const displayPrices = pricing.filter((p) => p.enabled).map(serializePublicPrice)
  const title =
    pickLocalized(course as unknown as Record<string, unknown>, locale, 'title') ?? course.title

  return {
    id: course.id,
    slug: course.slug,
    title,
    shortDescription:
      pickLocalized(course as unknown as Record<string, unknown>, locale, 'shortDescription') ??
      course.shortDescription,
    level: course.level,
    courseType: course.courseType,
    status: course.status,
    featured: course.featured,
    purchasable: coursePurchasable(course),
    coverImage: courseCoverForCatalog(course),
    lessonCount,
    totalDurationSeconds,
    durationCompleteness,
    accessDuration: serializeAccessDuration({
      kind: course.accessDuration?.kind ?? 'calendar_months',
      value: course.accessDuration?.value,
    }),
    displayPrices,
    publishedAt: course.publishedAt ?? null,
    audienceEligibility: (course.audienceEligibility as 'all' | 'female_only' | 'male_only') ?? 'all',
  }
}

export function toPublicCourseDetail(args: {
  course: Course
  locale: CatalogLocale
  duration: CourseDurationSummary
}) {
  const base = toPublicCourseListItem(args)
  const { course, locale } = args
  return {
    ...base,
    subtitle: pickLocalized(course as unknown as Record<string, unknown>, locale, 'subtitle') ?? course.subtitle,
    description:
      pickLocalized(course as unknown as Record<string, unknown>, locale, 'description') ?? course.description,
    instructor: course.instructor,
    commercialReady: course.commercialReady === true,
    catalogReady: course.catalogReady ?? false,
  }
}

export function toPublicSyllabusLesson(lesson: Lesson, locale: CatalogLocale) {
  return {
    id: lesson.id,
    sortOrder: lesson.sortOrder,
    title: pickLocalized(lesson as unknown as Record<string, unknown>, locale, 'title') ?? lesson.title,
    description:
      pickLocalized(lesson as unknown as Record<string, unknown>, locale, 'description') ?? lesson.description,
    durationSeconds: lesson.durationSeconds ?? null,
    previewAllowed: lesson.previewAllowed === true,
    videoConfigured: lesson.videoConfigured === true,
    // Asset readiness only — not authorization. Signed URLs require /playback + enrollment.
    playable: isLessonAssetPlayable(lesson),
    thumbnail: resolveLessonThumbnail(),
  }
}