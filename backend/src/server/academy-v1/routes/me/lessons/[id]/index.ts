import { jsonError, jsonOk } from '@/lib/api-response'
import { parseCatalogLocale } from '@/lib/catalog-locale'
import { resolveStudentFromRequest } from '@/lib/academy-request'
import { isLessonAssetPlayable } from '@/lib/lesson-asset-readiness'
import { EntitlementError, assertActiveStudent, requireLessonEntitlement } from '@/services/entitlement'
import { getPayloadInstance } from '@/lib/payload-proxy'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

export async function GET(request: Request, { params }: Params) {
  const { id } = await params
  const lessonId = Number(id)
  if (!Number.isFinite(lessonId)) return jsonError('Invalid lesson id.', 400, 'validation_error')

  const locale = parseCatalogLocale(request)
  const payload = await getPayloadInstance()

  try {
    const student = await resolveStudentFromRequest(payload, request)
    await assertActiveStudent(student)

    const { lesson, course, entitlement } = await requireLessonEntitlement(
      payload,
      student!.id,
      lessonId,
    )

    const assetPlayable = isLessonAssetPlayable(lesson)

    return jsonOk(
      {
        locale,
        effectiveStatus: entitlement.effectiveStatus,
        learningAccessAvailable: true,
        // Asset readiness; signed URL still requires GET .../playback (enrollment re-checked).
        playable: assetPlayable,
        lesson: {
          id: lesson.id,
          sortOrder: lesson.sortOrder,
          title: lesson.title,
          description: lesson.description,
          durationSeconds:
            typeof lesson.durationSeconds === 'number' && lesson.durationSeconds > 0
              ? lesson.durationSeconds
              : null,
          previewAllowed: lesson.previewAllowed === true,
          videoConfigured: lesson.videoConfigured === true,
          playable: assetPlayable,
        },
        course: {
          id: course.id,
          slug: course.slug,
          title: course.title,
        },
      },
      200,
      { 'Cache-Control': 'no-store, private' },
    )
  } catch (err) {
    if (err instanceof EntitlementError) {
      return jsonError(err.message, err.status, err.code)
    }
    throw err
  }
}