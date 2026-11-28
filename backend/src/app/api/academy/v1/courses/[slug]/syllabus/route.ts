import { jsonError, jsonOk } from '@/lib/api-response'
import { toPublicSyllabusLesson } from '@/lib/catalog-dto'
import { parseCatalogLocale } from '@/lib/catalog-locale'
import { COURSES_COLLECTION, LESSONS_COLLECTION, PUBLIC_CATALOG_STATUSES } from '@/lib/constants'
import { getPayloadInstance } from '@/lib/payload-proxy'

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

  const lessons = await payload.find({
    collection: LESSONS_COLLECTION,
    locale,
    fallbackLocale: locale === 'ar' ? 'en' : 'ar',
    where: {
      and: [
        { course: { equals: course.id } },
        { status: { equals: 'published' } },
      ],
    },
    sort: 'sortOrder',
    limit: 200,
    depth: 1,
    overrideAccess: true,
  })

  return jsonOk(
    {
      locale,
      slug: course.slug,
      lessons: lessons.docs.map((lesson) => toPublicSyllabusLesson(lesson, locale)),
    },
    200,
    { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=120' },
  )
}