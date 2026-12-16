import { jsonError, jsonOk } from '@/lib/api-response'
import { resolveStudentFromRequest } from '@/lib/academy-request'
import { EntitlementError, assertActiveStudent } from '@/services/entitlement'
import {
  ProgressValidationError,
  getLessonProgressDto,
  upsertLessonProgress,
  type ProgressUpsertBody,
} from '@/services/learning-progress'
import { getPayloadInstance } from '@/lib/payload-proxy'

export const dynamic = 'force-dynamic'
export const revalidate = 0

type Params = { params: Promise<{ id: string }> }

const PRIVATE_CACHE = 'private, no-store, max-age=0'

export async function GET(request: Request, { params }: Params) {
  const { id } = await params
  const lessonId = Number(id)
  if (!Number.isFinite(lessonId)) {
    return jsonError('Invalid lesson id.', 400, 'validation_error')
  }

  const payload = await getPayloadInstance()

  try {
    const student = await resolveStudentFromRequest(payload, request)
    await assertActiveStudent(student)
    const progress = await getLessonProgressDto(payload, student!.id, lessonId)
    return jsonOk({ progress }, 200, { 'Cache-Control': PRIVATE_CACHE, Pragma: 'no-cache' })
  } catch (err) {
    if (err instanceof EntitlementError) {
      return jsonError(err.message, err.status, err.code)
    }
    throw err
  }
}

export async function PUT(request: Request, { params }: Params) {
  const { id } = await params
  const lessonId = Number(id)
  if (!Number.isFinite(lessonId)) {
    return jsonError('Invalid lesson id.', 400, 'validation_error')
  }

  let body: Partial<ProgressUpsertBody>
  try {
    body = (await request.json()) as Partial<ProgressUpsertBody>
  } catch {
    return jsonError('Invalid JSON body.', 400, 'validation_error')
  }

  if (!body.clientReportedAt) {
    return jsonError('clientReportedAt is required.', 400, 'validation_error')
  }
  if (!body.markCompleted && body.lastPositionSeconds == null) {
    return jsonError('lastPositionSeconds is required.', 400, 'validation_error')
  }

  const payload = await getPayloadInstance()

  try {
    const student = await resolveStudentFromRequest(payload, request)
    await assertActiveStudent(student)
    const progress = await upsertLessonProgress(payload, student!.id, lessonId, {
      lastPositionSeconds: body.lastPositionSeconds,
      durationSeconds: body.durationSeconds,
      watchedDeltaSeconds: body.watchedDeltaSeconds,
      clientReportedAt: body.clientReportedAt,
      playing: body.playing,
      reason: body.reason,
      markCompleted: body.markCompleted === true,
    })
    return jsonOk({ progress }, 200, { 'Cache-Control': PRIVATE_CACHE, Pragma: 'no-cache' })
  } catch (err) {
    if (err instanceof ProgressValidationError) {
      return jsonError(err.message, 400, err.code)
    }
    if (err instanceof EntitlementError) {
      return jsonError(err.message, err.status, err.code)
    }
    throw err
  }
}