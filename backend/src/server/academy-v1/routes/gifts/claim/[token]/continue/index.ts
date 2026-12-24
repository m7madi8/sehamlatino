import { jsonOk } from '@/lib/api-response'
import {
  formatGiftRedeemSessionCookie,
  signGiftRedeemSession,
} from '@/lib/gift-redeem-session'
import { resolveGiftForRedeemSession } from '@/services/gift-landing'
import {
  giftLandingErrorResponse,
  guardGiftLandingRequest,
  parseLandingLocale,
} from '@/services/gift-landing-http'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ token: string }> }

/**
 * Binds this browser to the gift via a signed HttpOnly cookie, then points the client at the
 * redeem page. The code is NOT placed in the URL — redemption happens server-side through
 * `POST /me/gifts/redeem-session`.
 */
export async function POST(request: Request, { params }: Params) {
  const { token } = await params
  try {
    const blocked = await guardGiftLandingRequest(request, 'continue', token)
    if (blocked) return blocked

    const { voucherId, tokenHash } = await resolveGiftForRedeemSession(token)
    const locale = parseLandingLocale(request)
    const response = jsonOk(
      {
        continuePath: locale === 'en' ? '/en/redeem-gift.html' : '/redeem-gift.html',
        redeemSession: true,
      },
      200,
      { 'Cache-Control': 'private, no-store, max-age=0' },
    )
    response.headers.append(
      'Set-Cookie',
      formatGiftRedeemSessionCookie(signGiftRedeemSession({ voucherId, tokenHash })),
    )
    return response
  } catch (err) {
    return giftLandingErrorResponse(err)
  }
}
