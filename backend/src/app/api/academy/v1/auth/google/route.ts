import { jsonError } from '@/lib/api-response'
import {
  buildGoogleAuthorizeUrl,
  createOAuthState,
  createPkcePair,
  getGoogleOAuthConfig,
} from '@/lib/google-oauth'
import {
  OAUTH_PKCE_COOKIE,
  OAUTH_STATE_COOKIE,
  buildOAuthCookie,
  clearOAuthCookie,
} from '@/lib/oauth-cookies'
import { OAUTH_NEXT_COOKIE, sanitizeOAuthContinuePath } from '@/lib/oauth-continue'
import { checkRateLimit, clientRateLimitKey } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const config = getGoogleOAuthConfig()
  if (!config) {
    return jsonError('Google sign-in is not available.', 503, 'oauth_unavailable')
  }

  const limit = checkRateLimit(clientRateLimitKey(request, 'google'), 30, 15 * 60 * 1000)
  if (!limit.allowed) {
    return jsonError('Too many requests.', 429, 'rate_limited', { retryAfterSec: limit.retryAfterSec })
  }

  const url = new URL(request.url)
  const next = sanitizeOAuthContinuePath(url.searchParams.get('next'))

  const state = createOAuthState()
  const { verifier, challenge } = createPkcePair()
  const authorizeUrl = buildGoogleAuthorizeUrl(state, challenge, config)

  const headers = new Headers({ Location: authorizeUrl })
  headers.append('Set-Cookie', buildOAuthCookie(OAUTH_PKCE_COOKIE, verifier, 600))
  headers.append('Set-Cookie', buildOAuthCookie(OAUTH_STATE_COOKIE, state, 600))
  if (next) {
    headers.append('Set-Cookie', buildOAuthCookie(OAUTH_NEXT_COOKIE, next, 600))
  } else {
    headers.append('Set-Cookie', clearOAuthCookie(OAUTH_NEXT_COOKIE))
  }

  return new Response(null, { status: 302, headers })
}
