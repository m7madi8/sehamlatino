import { jsonError, jsonOk } from '@/lib/api-response'
import { parseCatalogLocale } from '@/lib/catalog-locale'
import { getPayloadInstance } from '@/lib/payload-proxy'
import { listPublishedPrivateLessonOfferings } from '@/services/private-lesson-offerings'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const locale = parseCatalogLocale(request)
  const payload = await getPayloadInstance()
  const offerings = await listPublishedPrivateLessonOfferings(payload, locale)
  return jsonOk({ locale, offerings })
}