import { jsonError, jsonOk } from '@/lib/api-response'
import { parseCatalogLocale } from '@/lib/catalog-locale'
import { resolveStudentFromRequest } from '@/lib/academy-request'
import { EntitlementError, assertActiveStudent } from '@/services/entitlement'
import { getCourseProgressSummary } from '@/services/learning-progress'
import { getPayloadInstance } from '@/lib/payload-proxy'

export const dynamic = 'force-dynamic'
export const revalidate = 0

type Params = { params: Promise<{ slug: string }> }

const PRIVATE_CACHE = 'private, no-store, max-age=0'

export async function GET(request: Request, { params }: Params) {
  const { slug } = await params
  const locale = parseCatalogLocale(request)
  const payload = await getPayloadInstance()

  try {
    const student = await resolveStudentFromRequest(payload, request)
    await assertActiveStudent(student)
    const progress = await getCourseProgressSummary(payload, student!.id, slug, locale)
    return jsonOk({ progress }, 200, { 'Cache-Control': PRIVATE_CACHE, Pragma: 'no-cache' })
  } catch (err) {
    if (err instanceof EntitlementError) {
      return jsonError(err.message, err.status, err.code)
    }
    throw err
  }
}