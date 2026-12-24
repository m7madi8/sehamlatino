import { jsonOk } from '@/lib/api-response'
import { loadGiftByPageToken } from '@/services/gift-landing'
import {
  giftLandingErrorResponse,
  guardGiftLandingRequest,
  parseLandingLocale,
} from '@/services/gift-landing-http'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ token: string }> }

/** Public gift preview — never contains the redemption code. */
export async function GET(request: Request, { params }: Params) {
  const { token } = await params
  try {
    const blocked = await guardGiftLandingRequest(request, 'preview', token)
    if (blocked) return blocked

    const gift = await loadGiftByPageToken(token, parseLandingLocale(request))
    return jsonOk({ gift }, 200, {
      'Cache-Control': 'private, no-store, max-age=0',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow',
    })
  } catch (err) {
    return giftLandingErrorResponse(err)
  }
}
