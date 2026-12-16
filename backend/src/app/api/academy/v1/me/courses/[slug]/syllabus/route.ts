import { jsonError, jsonOk } from '@/lib/api-response'
import { parseCatalogLocale } from '@/lib/catalog-locale'
import { resolveStudentFromRequest } from '@/lib/academy-request'
import {
  buildCourseSyllabusPayload,
  loadPublishedLessonsForCourse,
} from '@/services/course-syllabus'
import {
  EntitlementError,
  assertActiveStudent,
  requireCourseEntitlement,
} from '@/services/entitlement'
import { getPayloadInstance } from '@/lib/payload-proxy'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ slug: string }> }

/** Enrolled students only — includes private / non-catalog courses. */
export async function GET(request: Request, { params }: Params) {
  const { slug } = await params
  const locale = parseCatalogLocale(request)
  const payload = await getPayloadInstance()

  try {
    const student = await resolveStudentFromRequest(payload, request)
    await assertActiveStudent(student)

    const entitlement = await requireCourseEntitlement(payload, student!.id, slug)
    const lessonDocs = await loadPublishedLessonsForCourse(payload, entitlement.course.id, locale)

    return jsonOk(buildCourseSyllabusPayload(entitlement.course, lessonDocs, locale), 200, {
      'Cache-Control': 'no-store, private',
    })
  } catch (err) {
    if (err instanceof EntitlementError) {
      return jsonError(err.message, err.status, err.code)
    }
    throw err
  }
}