/**
 * Lesson completion policy — proposed default; override via env for client approval.
 * Completion is based on observed watch time relative to known duration, not seek-to-end.
 */
export const LESSON_COMPLETION_THRESHOLD = (() => {
  const raw = process.env.SEHAM_LESSON_COMPLETION_THRESHOLD
  if (raw == null || raw.trim() === '') return 0.9
  const n = Number(raw)
  if (!Number.isFinite(n) || n <= 0 || n > 1) return 0.9
  return n
})()

export const PROGRESS_COMPLETION_STATUSES = ['not_started', 'in_progress', 'completed'] as const
export type ProgressCompletionStatus = (typeof PROGRESS_COMPLETION_STATUSES)[number]

/** Maximum seconds credited per single progress heartbeat (anti-seek inflation). */
export const MAX_WATCH_DELTA_SECONDS = 35

/** How close to duration the playhead must be on an `ended` event to count as completion. */
export const PLAYBACK_END_NEAR_RATIO = 0.92

export function computeCoursePercentComplete(completed: number, eligible: number): number | null {
  if (!Number.isFinite(completed) || !Number.isFinite(eligible) || eligible <= 0) return null
  return Math.round((completed / eligible) * 1000) / 10
}

export function completionFromPlaybackEnd(
  reason: string | undefined,
  priorStatus: ProgressCompletionStatus,
  lastPosition: number,
  furthestPosition: number,
  durationSeconds: number | null,
): boolean {
  if (priorStatus === 'completed') return false
  if (reason !== 'ended') return false
  const peak = Math.max(lastPosition, furthestPosition)
  if (durationSeconds != null && durationSeconds > 0) {
    return peak >= durationSeconds * PLAYBACK_END_NEAR_RATIO
  }
  return peak >= 45
}