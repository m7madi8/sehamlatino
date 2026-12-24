import { jsonError, jsonOk } from '@/lib/api-response'
import { parseCatalogLocale } from '@/lib/catalog-locale'
import { COURSES_COLLECTION, PUBLIC_CATALOG_STATUSES } from '@/lib/constants'
import { getPayloadInstance } from '@/lib/payload-proxy'
import {
  buildCourseSyllabusPayload,
  loadPublishedLessonsForCourse,
} from '@/services/course-syllabus'

export const dynamic = 'force-dynamic'
export const revalidate = 0

type Params = { params: Promise<{ slug: string }> }

export async function GET(request: Request, { params }: Params) {
  const { slug } = await params
  const locale = parseCatalogLocale(request)
  const payload = await getPayloadInstance()

  const found = await payload.find({
    collection: COURSES_COLLECTION,
  where: {
      and: [
        { slug: { equals: slug.toLowerCase() } },
        { visibility: { equals: 'public' } },
        { status: { in: [...PUBLIC_CATALOG_STATUSES] } },
      ],
    },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })

  const course = found.docs[0]
  if (!course) {
    return jsonError('Course not found.', 404, 'not_found')
  }

  const lessonDocs = await loadPublishedLessonsForCourse(payload, course.id, locale)

  return jsonOk(buildCourseSyllabusPayload(course, lessonDocs, locale), 200, {
    'Cache-Control': 'public, max-age=60, stale-while-revalidate=120',
  })
}