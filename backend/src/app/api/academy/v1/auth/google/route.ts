import { jsonError } from '@/lib/api-response'
import {
  buildGoogleAuthorizeUrl,
  createOAuthState,
  createPkcePair,
  getGoogleOAuthConfig,
} from '@/lib/google-oauth'
import { checkRateLimit, clientRateLimitKey } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

const OAUTH_COOKIE = 'seham-oauth-pkce'
const STATE_COOKIE = 'seham-oauth-state'

export async function GET(request: Request) {
  const config = getGoogleOAuthConfig()
  if (!config) {
    return jsonError('Google sign-in is not available.', 503, 'oauth_unavailable')
  }

  const limit = checkRateLimit(clientRateLimitKey(request, 'google'), 30, 15 * 60 * 1000)
  if (!limit.allowed) {
    return jsonError('Too many requests.', 429, 'rate_limited', { retryAfterSec: limit.retryAfterSec })
  }

  const state = createOAuthState()
  const { verifier, challenge } = createPkcePair()
  const authorizeUrl = buildGoogleAuthorizeUrl(state, challenge, config)

  const headers = new Headers({ Location: authorizeUrl })
  headers.append(
    'Set-Cookie',
    `${OAUTH_COOKIE}=${verifier}; HttpOnly; Path=/; Max-Age=600; SameSite=Lax`,
  )
  headers.append('Set-Cookie', `${STATE_COOKIE}=${state}; HttpOnly; Path=/; Max-Age=600; SameSite=Lax`)

  return new Response(null, { status: 302, headers })
}