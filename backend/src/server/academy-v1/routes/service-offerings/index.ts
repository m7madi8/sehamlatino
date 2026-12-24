import { jsonOk } from '@/lib/api-response'
import { parseCatalogLocale } from '@/lib/catalog-locale'
import { pickLocalized } from '@/lib/catalog-dto'
import { SERVICE_OFFERINGS_COLLECTION } from '@/lib/constants'
import { getPayloadInstance } from '@/lib/payload-proxy'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const locale = parseCatalogLocale(request)
  const payload = await getPayloadInstance()

  const rows = await payload.find({
    collection: SERVICE_OFFERINGS_COLLECTION,
    where: { status: { equals: 'published' } },
    sort: 'sortOrder',
    limit: 100,
    locale,
    fallbackLocale: 'ar',
    overrideAccess: true,
  })

  const offerings = rows.docs.map((doc) => ({
    slug: doc.slug,
    kind: doc.kind,
    title:
      pickLocalized(doc as unknown as Record<string, unknown>, locale, 'title') ??
      (typeof doc.title === 'string' ? doc.title : doc.slug),
    description:
      pickLocalized(doc as unknown as Record<string, unknown>, locale, 'description') ??
      (typeof doc.description === 'string' ? doc.description : undefined),
    audienceEligibility: doc.audienceEligibility ?? 'all',
    pricingMode: doc.pricingMode ?? 'quote_required',
  }))

  return jsonOk({ offerings })
}