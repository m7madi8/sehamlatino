import { jsonError, jsonOk } from '@/lib/api-response'
import { resolveStudentFromRequest } from '@/lib/academy-request'
import { EntitlementError, assertActiveStudent } from '@/services/entitlement'
import { BunnyIntegrationError } from '@/services/bunny-stream'
import { authorizeLessonPlayback } from '@/services/lesson-playback'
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

    const playback = await authorizeLessonPlayback(payload, student!.id, lessonId)

    return jsonOk(playback, 200, {
      'Cache-Control': PRIVATE_CACHE,
      Pragma: 'no-cache',
    })
  } catch (err) {
    if (err instanceof EntitlementError) {
      const res = jsonError(err.message, err.status, err.code)
      res.headers.set('Cache-Control', PRIVATE_CACHE)
      return res
    }
    if (err instanceof BunnyIntegrationError) {
      const res = jsonError(err.message, err.status, err.code)
      res.headers.set('Cache-Control', PRIVATE_CACHE)
      return res
    }
    payload.logger.error({ err, msg: 'playback authorization failed' })
    const res = jsonError('Playback is not available.', 500, 'playback_error')
    res.headers.set('Cache-Control', PRIVATE_CACHE)
    return res
  }
}