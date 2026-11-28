import { jsonError, jsonOk } from '@/lib/api-response'
import { toPublicCourseDetail } from '@/lib/catalog-dto'
import { parseCatalogLocale } from '@/lib/catalog-locale'
import { COURSES_COLLECTION, PUBLIC_CATALOG_STATUSES } from '@/lib/constants'
import { getPayloadInstance } from '@/lib/payload-proxy'
import { getCourseLessonStats } from '@/services/catalog-stats'

export const dynamic = 'force-dynamic'
export const revalidate = 0

type Params = { params: Promise<{ slug: string }> }

export async function GET(request: Request, { params }: Params) {
  const { slug } = await params
  const locale = parseCatalogLocale(request)
  const payload = await getPayloadInstance()

  const found = await payload.find({
    collection: COURSES_COLLECTION,
    locale,
    fallbackLocale: locale === 'ar' ? 'en' : 'ar',
    where: {
      and: [
        { slug: { equals: slug.toLowerCase() } },
        { visibility: { equals: 'public' } },
        { status: { in: [...PUBLIC_CATALOG_STATUSES] } },
      ],
    },
    limit: 1,
    depth: 1,
    overrideAccess: true,
  })

  const course = found.docs[0]
  if (!course) {
    return jsonError('Course not found.', 404, 'not_found')
  }

  const stats = await getCourseLessonStats(payload, course.id)

  return jsonOk(
    {
      locale,
      course: toPublicCourseDetail({
        course,
        locale,
        lessonCount: stats.lessonCount,
        totalDurationSeconds: stats.totalDurationSeconds,
      }),
    },
    200,
    { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=120' },
  )
}