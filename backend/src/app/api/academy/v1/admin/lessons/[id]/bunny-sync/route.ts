import { jsonError, jsonOk } from '@/lib/api-response'
import { resolveAdminFromRequest } from '@/lib/admin-request'
import { LESSONS_COLLECTION } from '@/lib/constants'
import {
  BunnyIntegrationError,
  fetchBunnyVideoMetadata,
  getBunnyIntegrationStatus,
} from '@/services/bunny-stream'
import { getPayloadInstance } from '@/lib/payload-proxy'
import { recordSecurityAudit } from '@/services/audit-log'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

export async function POST(request: Request, { params }: Params) {
  const payload = await getPayloadInstance()
  const admin = await resolveAdminFromRequest(payload, request)
  if (!admin) return jsonError('Administrator access required.', 403, 'admin_required')

  const { id } = await params
  const lessonId = Number(id)
  if (!Number.isFinite(lessonId)) return jsonError('Invalid lesson id.', 400, 'validation_error')

  const status = getBunnyIntegrationStatus()
  if (status.managementApi !== 'configured') {
    return jsonError('Bunny management API is not configured.', 503, 'bunny_management_unavailable')
  }

  const lesson = await payload.findByID({
    collection: LESSONS_COLLECTION,
    id: lessonId,
    overrideAccess: true,
  })

  const videoId = lesson.bunnyVideoId?.trim()
  if (!videoId) return jsonError('Lesson has no Bunny video reference.', 400, 'video_unconfigured')

  try {
    const meta = await fetchBunnyVideoMetadata(videoId, lesson.bunnyLibraryId)
    const verifiedAt = new Date().toISOString()
    const update: Record<string, unknown> = {
      videoVerificationStatus: meta.exists ? 'verified' : 'failed',
      videoVerifiedAt: verifiedAt,
    }
    if (meta.exists && typeof meta.lengthSeconds === 'number' && meta.lengthSeconds > 0) {
      update.durationSeconds = meta.lengthSeconds
    }

    await payload.update({
      collection: LESSONS_COLLECTION,
      id: lessonId,
      data: update,
      overrideAccess: true,
      user: admin,
    })

    await recordSecurityAudit(payload, 'lesson_video_metadata_synced', {
      actorType: 'admin',
      actorId: admin.id,
      subjectType: 'lesson',
      subjectId: String(lessonId),
      metadata: {
        exists: meta.exists,
        lengthSeconds: meta.lengthSeconds ?? null,
      },
    })

    return jsonOk({
      lessonId,
      verificationStatus: meta.exists ? 'verified' : 'failed',
      durationSeconds: meta.lengthSeconds ?? null,
      integration: status,
    })
  } catch (err) {
    if (err instanceof BunnyIntegrationError) return jsonError(err.message, err.status, err.code)
    throw err
  }
}