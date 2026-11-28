export type DurationCompleteness = 'unknown' | 'partial' | 'verified'

export type CourseDurationSummary = {
  lessonCount: number
  totalDurationSeconds: number | null
  durationCompleteness: DurationCompleteness
}

export function summarizeLessonDurations(
  lessons: { durationSeconds?: number | null }[],
): CourseDurationSummary {
  const lessonCount = lessons.length
  if (lessonCount === 0) {
    return { lessonCount: 0, totalDurationSeconds: null, durationCompleteness: 'unknown' }
  }

  let withDuration = 0
  let total = 0
  for (const lesson of lessons) {
    if (typeof lesson.durationSeconds === 'number' && lesson.durationSeconds > 0) {
      withDuration += 1
      total += lesson.durationSeconds
    }
  }

  if (withDuration === 0) {
    return { lessonCount, totalDurationSeconds: null, durationCompleteness: 'unknown' }
  }
  if (withDuration < lessonCount) {
    return { lessonCount, totalDurationSeconds: total, durationCompleteness: 'partial' }
  }
  return { lessonCount, totalDurationSeconds: total, durationCompleteness: 'verified' }
}