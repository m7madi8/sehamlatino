import { jsonOk } from '@/lib/api-response'
import { revealGiftCoupon } from '@/services/gift-landing'
import {
  giftLandingErrorResponse,
  guardGiftLandingRequest,
  parseLandingLocale,
} from '@/services/gift-landing-http'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ token: string }> }

/** Reveals the redemption code to the link holder (requires the gift to be opened first). */
export async function POST(request: Request, { params }: Params) {
  const { token } = await params
  try {
    const blocked = await guardGiftLandingRequest(request, 'reveal', token)
    if (blocked) return blocked

    const result = await revealGiftCoupon(token, parseLandingLocale(request))
    return jsonOk({ coupon: result }, 200, {
      'Cache-Control': 'private, no-store, max-age=0',
      Pragma: 'no-cache',
    })
  } catch (err) {
    return giftLandingErrorResponse(err)
  }
}
