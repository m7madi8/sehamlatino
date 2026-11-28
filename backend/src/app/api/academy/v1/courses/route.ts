import { jsonOk } from '@/lib/api-response'
import { toPublicCourseListItem } from '@/lib/catalog-dto'
import { parseCatalogLocale } from '@/lib/catalog-locale'
import { COURSES_COLLECTION, PUBLIC_CATALOG_STATUSES } from '@/lib/constants'
import { getPayloadInstance } from '@/lib/payload-proxy'
import { getCourseLessonStats } from '@/services/catalog-stats'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(request: Request) {
  const locale = parseCatalogLocale(request)
  const payload = await getPayloadInstance()

  const courses = await payload.find({
    collection: COURSES_COLLECTION,
    locale,
    fallbackLocale: locale === 'ar' ? 'en' : 'ar',
    where: {
      and: [
        { visibility: { equals: 'public' } },
        { status: { in: [...PUBLIC_CATALOG_STATUSES] } },
      ],
    },
    sort: 'sortOrder',
    limit: 100,
    depth: 1,
    overrideAccess: true,
  })

  const items = []
  for (const course of courses.docs) {
    const stats = await getCourseLessonStats(payload, course.id)
    items.push(
      toPublicCourseListItem({
        course,
        locale,
        lessonCount: stats.lessonCount,
        totalDurationSeconds: stats.totalDurationSeconds,
      }),
    )
  }

  return jsonOk(
    { locale, courses: items },
    200,
    { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=120' },
  )
}