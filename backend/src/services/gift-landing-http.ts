import { jsonError } from '@/lib/api-response'
import { checkPgRateLimit } from '@/lib/rate-limit-pg'
import { isOriginAllowed } from '@/lib/request-security'
import { GiftLandingError, giftTokenRateLimitId } from '@/services/gift-landing'

const WINDOW_MS = 10 * 60 * 1000

export type GiftLandingAction = 'preview' | 'open' | 'reveal' | 'continue'

const IP_LIMITS: Record<GiftLandingAction, number> = {
  preview: 60,
  open: 30,
  reveal: 30,
  continue: 30,
}

/** Per-link ceilings (a real recipient needs a handful of calls; scrapers need thousands). */
const TOKEN_LIMITS: Record<GiftLandingAction, number> = {
  preview: 60,
  open: 20,
  reveal: 15,
  continue: 15,
}

function clientIp(request: Request): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown'
  )
}

export function parseLandingLocale(request: Request): 'ar' | 'en' {
  const url = new URL(request.url)
  const raw = (url.searchParams.get('lang') ?? url.searchParams.get('locale') ?? '').toLowerCase()
  return raw === 'en' ? 'en' : 'ar'
}

/**
 * Shared guard for public gift-claim endpoints: same-origin check for mutations + PG rate limits.
 * Returns a Response when the request must be rejected, otherwise null.
 */
export async function guardGiftLandingRequest(
  request: Request,
  action: GiftLandingAction,
  token: string,
): Promise<Response | null> {
  if (action !== 'preview' && !isOriginAllowed(request)) {
    return jsonError('Origin not allowed.', 403, 'cors_forbidden')
  }

  const ip = await checkPgRateLimit(`gift-landing:${action}:ip:${clientIp(request)}`, IP_LIMITS[action], WINDOW_MS)
  const link = await checkPgRateLimit(
    `gift-landing:${action}:link:${giftTokenRateLimitId(token)}`,
    TOKEN_LIMITS[action],
    WINDOW_MS,
  )
  const blocked = !ip.allowed ? ip : !link.allowed ? link : null
  if (blocked) {
    return Response.json(
      { error: 'Too many requests. Please wait and try again.', code: 'rate_limited' },
      {
        status: 429,
        headers: {
          'Cache-Control': 'no-store',
          'Retry-After': String(blocked.retryAfterSec ?? 60),
        },
      },
    )
  }
  return null
}

export function giftLandingErrorResponse(err: unknown): Response {
  if (err instanceof GiftLandingError) return jsonError(err.message, err.status, err.code)
  throw err
}
