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