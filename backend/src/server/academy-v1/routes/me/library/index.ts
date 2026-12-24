import { jsonError, jsonOk } from '@/lib/api-response'
import { parseCatalogLocale } from '@/lib/catalog-locale'
import { resolveStudentFromRequest } from '@/lib/academy-request'
import { EntitlementError, assertActiveStudent, getStudentLibrary } from '@/services/entitlement'
import { getLibraryProgressForCourse } from '@/services/learning-progress'
import { getPayloadInstance } from '@/lib/payload-proxy'
import type { Course } from '@/payload-types'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const locale = parseCatalogLocale(request)
  const payload = await getPayloadInstance()

  try {
    const student = await resolveStudentFromRequest(payload, request)
    await assertActiveStudent(student)
    const library = await getStudentLibrary(payload, student!.id, locale)
    const enriched = await Promise.all(
      library.map(async (row) => {
        if (!row.learningAccessAvailable) {
          return { ...row, progress: null }
        }
        const courseRecord = await payload.findByID({
          collection: 'courses',
          id: row.course.id,
          depth: 0,
          overrideAccess: true,
        })
        const progress = await getLibraryProgressForCourse(
          payload,
          student!.id,
          courseRecord as Course,
          locale,
        )
        return { ...row, progress }
      }),
    )
    return jsonOk({ locale, library: enriched }, 200, { 'Cache-Control': 'no-store, private' })
  } catch (err) {
    if (err instanceof EntitlementError) {
      return jsonError(err.message, err.status, err.code)
    }
    throw err
  }
}