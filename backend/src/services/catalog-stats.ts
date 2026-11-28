import type { Payload } from 'payload'

import { LESSONS_COLLECTION } from '@/lib/constants'

export async function getCourseLessonStats(
  payload: Payload,
  courseId: number,
): Promise<{ lessonCount: number; totalDurationSeconds: number }> {
  const lessons = await payload.find({
    collection: LESSONS_COLLECTION,
    where: {
      and: [
        { course: { equals: courseId } },
        { status: { equals: 'published' } },
      ],
    },
    limit: 500,
    depth: 0,
    overrideAccess: true,
  })

  let totalDurationSeconds = 0
  for (const lesson of lessons.docs) {
    if (typeof lesson.durationSeconds === 'number' && lesson.durationSeconds > 0) {
      totalDurationSeconds += lesson.durationSeconds
    }
  }

  return { lessonCount: lessons.totalDocs, totalDurationSeconds }
}