import type { Payload } from 'payload'

import type { LessonEditorInput } from '@/academy-os/actions/lessons'
import { LESSONS_COLLECTION } from '@/lib/constants'

export async function loadLessonEditorState(payload: Payload, lessonId: number): Promise<LessonEditorInput> {
  const [ar, en] = await Promise.all([
    payload.findByID({ collection: LESSONS_COLLECTION, id: lessonId, depth: 0, locale: 'ar', overrideAccess: true }),
    payload.findByID({ collection: LESSONS_COLLECTION, id: lessonId, depth: 0, locale: 'en', overrideAccess: true }),
  ])

  const courseId = typeof ar.course === 'object' ? ar.course.id : ar.course

  return {
    courseId,
    sortOrder: ar.sortOrder,
    status: ar.status,
    previewAllowed: ar.previewAllowed ?? false,
    durationSeconds: ar.durationSeconds,
    bunnyVideoId: ar.bunnyVideoId ?? '',
    bunnyLibraryId: ar.bunnyLibraryId ?? '',
    thumbnailId: typeof ar.thumbnail === 'object' && ar.thumbnail ? ar.thumbnail.id : (ar.thumbnail as number | null),
    contentAr: { title: ar.title, description: ar.description ?? '' },
    contentEn: { title: en.title ?? '', description: en.description ?? '' },
  }
}

export async function nextLessonSortOrder(payload: Payload, courseId: number): Promise<number> {
  const latest = await payload.find({
    collection: LESSONS_COLLECTION,
    where: { course: { equals: courseId } },
    sort: '-sortOrder',
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  return (latest.docs[0]?.sortOrder ?? 0) + 1
}