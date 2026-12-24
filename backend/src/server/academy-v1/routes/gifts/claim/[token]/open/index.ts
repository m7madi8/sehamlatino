import { jsonOk } from '@/lib/api-response'
import { markGiftOpened } from '@/services/gift-landing'
import {
  giftLandingErrorResponse,
  guardGiftLandingRequest,
  parseLandingLocale,
} from '@/services/gift-landing-http'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ token: string }> }

/** Recipient unwrapped the gift (idempotent). */
export async function POST(request: Request, { params }: Params) {
  const { token } = await params
  try {
    const blocked = await guardGiftLandingRequest(request, 'open', token)
    if (blocked) return blocked

    const result = await markGiftOpened(token, parseLandingLocale(request))
    return jsonOk(result, 200, { 'Cache-Control': 'private, no-store, max-age=0' })
  } catch (err) {
    return giftLandingErrorResponse(err)
  }
}
