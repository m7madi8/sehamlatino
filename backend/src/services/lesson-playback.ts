import type { Payload } from 'payload'

import { LESSONS_COLLECTION } from '@/lib/constants'
import type { Lesson } from '@/payload-types'
import { EntitlementError, requireLessonEntitlement } from '@/services/entitlement'
import { BunnyIntegrationError, issueEmbedPlayback } from '@/services/bunny-stream'

export type LessonPlaybackResponse = {
  lessonId: number
  provider: 'bunny'
  embedUrl: string
  expiresAt: string
  refreshable: boolean
}

export async function authorizeLessonPlayback(
  payload: Payload,
  studentId: number,
  lessonId: number,
): Promise<LessonPlaybackResponse> {
  const { lesson, entitlement } = await requireLessonEntitlement(payload, studentId, lessonId)

  const bunnyVideoId = lesson.bunnyVideoId?.trim()
  if (!bunnyVideoId || lesson.videoProvider !== 'bunny' || !lesson.videoConfigured) {
    throw new EntitlementError('Lesson video is not configured.', 'video_unconfigured', 503)
  }

  try {
    const playback = issueEmbedPlayback({
      videoId: bunnyVideoId,
      libraryIdOverride: lesson.bunnyLibraryId,
      enrollmentExpiresAt: entitlement.enrollment.expiresAt ?? null,
    })

    return {
      lessonId: lesson.id,
      provider: playback.provider,
      embedUrl: playback.embedUrl,
      expiresAt: playback.expiresAt,
      refreshable: true,
    }
  } catch (err) {
    if (err instanceof BunnyIntegrationError) throw err
    throw err
  }
}

export function lessonVideoReadiness(lesson: Lesson): {
  configurationStatus: 'unconfigured' | 'configured'
  verificationStatus: 'unverified' | 'verified' | 'failed'
} {
  const configured = Boolean(lesson.bunnyVideoId?.trim() && lesson.videoConfigured)
  const verificationStatus =
    lesson.videoVerificationStatus === 'verified'
      ? 'verified'
      : lesson.videoVerificationStatus === 'failed'
        ? 'failed'
        : 'unverified'
  return {
    configurationStatus: configured ? 'configured' : 'unconfigured',
    verificationStatus,
  }
}

export async function loadLessonForPlaybackCheck(payload: Payload, lessonId: number): Promise<Lesson> {
  return (await payload.findByID({
    collection: LESSONS_COLLECTION,
    id: lessonId,
    depth: 0,
    overrideAccess: true,
  })) as Lesson
}