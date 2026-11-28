import type { Payload } from 'payload'

import { summarizeLessonDurations, type CourseDurationSummary } from '@/lib/course-duration'
import { LESSONS_COLLECTION } from '@/lib/constants'

export async function getCourseLessonStatsDetailed(
  payload: Payload,
  courseId: number,
): Promise<CourseDurationSummary> {
  const lessons = await payload.find({
    collection: LESSONS_COLLECTION,
    where: {
      and: [{ course: { equals: courseId } }, { status: { equals: 'published' } }],
    },
    limit: 500,
    depth: 0,
    overrideAccess: true,
  })

  return summarizeLessonDurations(lessons.docs)
}

/** @deprecated Prefer getCourseLessonStatsDetailed for nullable verified durations. */
export async function getCourseLessonStats(
  payload: Payload,
  courseId: number,
): Promise<{ lessonCount: number; totalDurationSeconds: number }> {
  const summary = await getCourseLessonStatsDetailed(payload, courseId)
  return {
    lessonCount: summary.lessonCount,
    totalDurationSeconds: summary.totalDurationSeconds ?? 0,
  }
}