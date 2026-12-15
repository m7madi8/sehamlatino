/**
 * Asset readiness for UI — distinct from enrollment authorization.
 * `true` means a Bunny video is configured so an entitled student may request `/playback`.
 * Never implies anonymous access or that a signed URL is included.
 */
export function isLessonAssetPlayable(lesson: {
  videoConfigured?: boolean | null
  bunnyVideoId?: string | null
}): boolean {
  return (
    lesson.videoConfigured === true ||
    Boolean(lesson.bunnyVideoId && String(lesson.bunnyVideoId).trim())
  )
}
