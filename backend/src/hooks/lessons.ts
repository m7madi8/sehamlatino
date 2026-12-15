import type { CollectionBeforeChangeHook } from 'payload'

import { recordSecurityAudit } from '@/services/audit-log'

export const syncLessonVideoFlags: CollectionBeforeChangeHook = ({ data, originalDoc }) => {
  if (!data) return data
  const hasVideo = Boolean(data.bunnyVideoId && String(data.bunnyVideoId).trim())
  data.videoProvider = hasVideo ? 'bunny' : 'unconfigured'
  data.videoConfigured = hasVideo
  data.videoConfigurationStatus = hasVideo ? 'configured' : 'unconfigured'
  if (!hasVideo) {
    data.videoVerificationStatus = 'unverified'
    data.videoVerifiedAt = null
  } else if (originalDoc && originalDoc.bunnyVideoId !== data.bunnyVideoId) {
    // Reset verification when the video id changes, unless this write already sets it
    // (e.g. catalog sync that verified durations against Bunny in the same update).
    if (!Object.prototype.hasOwnProperty.call(data, 'videoVerificationStatus')) {
      data.videoVerificationStatus = 'unverified'
      data.videoVerifiedAt = null
    }
  }
  return data
}

export const validateLessonOrder: CollectionBeforeChangeHook = async ({ data, req, originalDoc }) => {
  if (!data) return data
  if (typeof data.sortOrder !== 'number' || data.sortOrder < 1) {
    throw new Error('Lesson sortOrder must be a positive integer.')
  }
  if (typeof data.durationSeconds === 'number' && data.durationSeconds < 0) {
    throw new Error('durationSeconds cannot be negative.')
  }

  const courseId = typeof data.course === 'object' ? data.course?.id : data.course
  if (!courseId) throw new Error('Every lesson must belong to a course.')

  if (req?.payload) {
    const siblings = await req.payload.find({
      collection: 'lessons',
      where: {
        and: [
          { course: { equals: courseId } },
          { sortOrder: { equals: data.sortOrder } },
          ...(originalDoc?.id ? [{ id: { not_equals: originalDoc.id } }] : []),
        ],
      },
      limit: 1,
      overrideAccess: true,
    })
    if (siblings.docs.length > 0) {
      throw new Error(`Duplicate lesson order ${data.sortOrder} for this course.`)
    }
  }

  return data
}

export const auditLessonChanges: CollectionBeforeChangeHook = async ({
  data,
  originalDoc,
  operation,
  req,
}) => {
  if (operation === 'update' && originalDoc && req?.user) {
    if (originalDoc.status !== data?.status && data?.status === 'published') {
      await recordSecurityAudit(req.payload, 'lesson_published', {
        actorType: 'admin',
        actorId: req.user.id,
        subjectType: 'lesson',
        subjectId: String(originalDoc.id),
      })
    }
    if (originalDoc.bunnyVideoId !== data?.bunnyVideoId) {
      await recordSecurityAudit(req.payload, 'lesson_video_reference_changed', {
        actorType: 'admin',
        actorId: req.user.id,
        subjectType: 'lesson',
        subjectId: String(originalDoc.id),
        metadata: { configured: Boolean(data?.bunnyVideoId) },
      })
    }
  }
  return data
}