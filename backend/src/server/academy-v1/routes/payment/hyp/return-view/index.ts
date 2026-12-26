import { jsonError, jsonOk } from '@/lib/api-response'
import { isPublicOrderReference } from '@/lib/hyp-return-routing'
import { buildHypReturnView } from '@/services/hyp-return-view'
import { getPayloadInstance } from '@/lib/payload-proxy'

export const dynamic = 'force-dynamic'

const PUBLIC_CACHE = 'public, max-age=0, s-maxage=0, must-revalidate'

/**
 * Public, sanitized payment-return snapshot for static return pages.
 * Never exposes PII — journey and status come only from persisted order data.
 */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const order = (url.searchParams.get('order') || '').trim()
  if (!order) {
    return jsonError('Order reference is required.', 400, 'validation_error')
  }
  if (!isPublicOrderReference(order)) {
    return jsonError('Invalid order reference.', 400, 'validation_error')
  }

  const payload = await getPayloadInstance()
  const view = await buildHypReturnView(payload, order)
  if (!view) {
    return jsonError('Order not found.', 404, 'not_found')
  }

  return jsonOk({ view }, 200, { 'Cache-Control': PUBLIC_CACHE })
}