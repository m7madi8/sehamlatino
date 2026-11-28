'use server'

import { withStaffPayload } from '@/academy-os/actions/staff'
import { safeRevalidate } from '@/academy-os/lib/revalidate'
import { LESSONS_COLLECTION } from '@/lib/constants'
import { fetchBunnyVideoMetadata, getBunnyIntegrationStatus } from '@/services/bunny-stream'
import { recordSecurityAudit } from '@/services/audit-log'

export type LessonContentInput = { title: string; description?: string }

export type LessonEditorInput = {
  courseId: number
  sortOrder: number
  status: 'draft' | 'published'
  previewAllowed: boolean
  durationSeconds?: number | null
  bunnyVideoId?: string | null
  bunnyLibraryId?: string | null
  thumbnailId?: number | null
  contentAr: LessonContentInput
  contentEn: LessonContentInput
}

export async function saveLesson(lessonId: number | null, input: LessonEditorInput) {
  return withStaffPayload(async ({ payload, user }) => {
    const base = {
      course: input.courseId,
      sortOrder: input.sortOrder,
      status: input.status,
      previewAllowed: input.previewAllowed,
      durationSeconds: input.durationSeconds ?? undefined,
      bunnyVideoId: input.bunnyVideoId?.trim() || undefined,
      bunnyLibraryId: input.bunnyLibraryId?.trim() || undefined,
      thumbnail: input.thumbnailId ?? undefined,
    }

    let id = lessonId
    if (!id) {
      if (!input.contentAr.title.trim()) throw new Error('Arabic lesson title is required.')
      const created = await payload.create({
        collection: LESSONS_COLLECTION,
        data: {
          ...base,
          title: input.contentAr.title.trim(),
          description: input.contentAr.description?.trim() || undefined,
        },
        locale: 'ar',
        user,
        overrideAccess: false,
      })
      id = created.id
    }

    await payload.update({
      collection: LESSONS_COLLECTION,
      id,
      data: base,
      user,
      overrideAccess: false,
    })

    await payload.update({
      collection: LESSONS_COLLECTION,
      id,
      locale: 'ar',
      data: {
        title: input.contentAr.title.trim(),
        description: input.contentAr.description?.trim() || undefined,
      },
      user,
      overrideAccess: false,
    })

    await payload.update({
      collection: LESSONS_COLLECTION,
      id,
      locale: 'en',
      data: {
        title: input.contentEn.title.trim(),
        description: input.contentEn.description?.trim() || undefined,
      },
      user,
      overrideAccess: false,
    })

    safeRevalidate('/os/lessons')
    safeRevalidate(`/os/lessons/${id}/edit`)
    safeRevalidate(`/os/courses/${input.courseId}/edit`)
    return { ok: true as const, id }
  })
}

export async function reorderLesson(lessonId: number, newOrder: number) {
  return withStaffPayload(async ({ payload, user }) => {
    await payload.update({
      collection: LESSONS_COLLECTION,
      id: lessonId,
      data: { sortOrder: newOrder },
      user,
      overrideAccess: false,
    })
    safeRevalidate('/os/lessons')
    return { ok: true as const }
  })
}

export async function syncLessonBunnyMetadata(lessonId: number) {
  return withStaffPayload(async ({ payload, user }) => {
    const status = getBunnyIntegrationStatus()
    if (status.managementApi !== 'configured') {
      throw new Error('Bunny management API is not configured.')
    }

    const lesson = await payload.findByID({
      collection: LESSONS_COLLECTION,
      id: lessonId,
      overrideAccess: true,
    })

    const videoId = lesson.bunnyVideoId?.trim()
    if (!videoId) throw new Error('No Bunny video reference on this lesson.')

    const meta = await fetchBunnyVideoMetadata(videoId, lesson.bunnyLibraryId)
    const update: Record<string, unknown> = {
      videoVerificationStatus: meta.exists ? 'verified' : 'failed',
      videoVerifiedAt: new Date().toISOString(),
    }
    if (meta.exists && typeof meta.lengthSeconds === 'number' && meta.lengthSeconds > 0) {
      update.durationSeconds = meta.lengthSeconds
    }

    await payload.update({
      collection: LESSONS_COLLECTION,
      id: lessonId,
      data: update,
      user,
      overrideAccess: false,
    })

    await recordSecurityAudit(payload, 'lesson_video_metadata_synced', {
      actorType: 'admin',
      actorId: user.id,
      subjectType: 'lesson',
      subjectId: String(lessonId),
      metadata: { exists: meta.exists, lengthSeconds: meta.lengthSeconds ?? null },
    })

    safeRevalidate(`/os/lessons/${lessonId}/edit`)
    return {
      ok: true as const,
      verificationStatus: meta.exists ? 'verified' : 'failed',
      durationSeconds: meta.lengthSeconds ?? null,
    }
  })
}