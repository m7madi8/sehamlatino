import { jsonOk } from '@/lib/api-response'
import { parseCatalogLocale } from '@/lib/catalog-locale'
import { listPublicGiftProducts } from '@/services/gift-catalog'
import { getPayloadInstance } from '@/lib/payload-proxy'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const locale = parseCatalogLocale(request)
  const payload = await getPayloadInstance()
  const gifts = await listPublicGiftProducts(payload, locale)
  return jsonOk({ locale, gifts }, 200, { 'Cache-Control': 'private, no-store, max-age=0' })
}