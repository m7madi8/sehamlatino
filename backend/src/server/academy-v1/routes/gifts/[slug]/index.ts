import { jsonError, jsonOk } from '@/lib/api-response'
import { parseCatalogLocale } from '@/lib/catalog-locale'
import { getPublicGiftProduct } from '@/services/gift-catalog'
import { getPayloadInstance } from '@/lib/payload-proxy'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ slug: string }> }

export async function GET(request: Request, { params }: Params) {
  const { slug } = await params
  const locale = parseCatalogLocale(request)
  const payload = await getPayloadInstance()
  const gift = await getPublicGiftProduct(payload, slug, locale)
  if (!gift) return jsonError('Gift not found.', 404, 'not_found')
  return jsonOk({ gift }, 200, { 'Cache-Control': 'private, no-store, max-age=0' })
}