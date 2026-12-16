import type { Payload } from 'payload'

import { toPublicSyllabusLesson, type CatalogLocale } from '@/lib/catalog-dto'
import { LESSONS_COLLECTION } from '@/lib/constants'
import type { Course, Lesson } from '@/payload-types'

export type CourseSyllabusPayload = {
  locale: CatalogLocale
  slug: string
  lessons: ReturnType<typeof toPublicSyllabusLesson>[]
}

export async function loadPublishedLessonsForCourse(
  payload: Payload,
  courseId: number,
  locale: CatalogLocale,
): Promise<Lesson[]> {
  const lessons = await payload.find({
    collection: LESSONS_COLLECTION,
    locale,
    fallbackLocale: locale === 'ar' ? 'en' : 'ar',
    where: {
      and: [{ course: { equals: courseId } }, { status: { equals: 'published' } }],
    },
    sort: 'sortOrder',
    limit: 200,
    depth: 1,
    overrideAccess: true,
  })
  return lessons.docs as Lesson[]
}

export function buildCourseSyllabusPayload(
  course: Pick<Course, 'slug'>,
  lessonDocs: Lesson[],
  locale: CatalogLocale,
): CourseSyllabusPayload {
  return {
    locale,
    slug: course.slug,
    lessons: lessonDocs.map((lesson) => toPublicSyllabusLesson(lesson, locale)),
  }
}