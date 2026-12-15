/**
 * Safe post-OAuth continue paths (open-redirect protection).
 * Only same-site relative academy pages are allowed.
 */

const ALLOWED_PATHS = new Set([
  '/account.html',
  '/en/account.html',
  '/checkout.html',
  '/en/checkout.html',
  '/library.html',
  '/en/library.html',
  '/online-course.html',
  '/en/online-course.html',
  '/courses.html',
  '/en/courses.html',
  '/redeem-gift.html',
  '/en/redeem-gift.html',
])

/** Private gift landing pages: `/gift/<43-char base64url token>` (token charset only, no traversal). */
const GIFT_LANDING_PATH = /^\/gift\/[A-Za-z0-9_-]{43}$/

export const OAUTH_NEXT_COOKIE = 'seham-oauth-next'
export const DEFAULT_OAUTH_LANDING = '/account.html'

/** Normalize and allow-list a continue path. Returns null if unsafe. */
export function sanitizeOAuthContinuePath(raw: string | null | undefined): string | null {
  if (!raw) return null
  let value = String(raw).trim()
  if (!value) return null
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith('//') || value.includes('\\')) {
    return null
  }
  if (value.includes('..')) return null
  if (!value.startsWith('/')) value = `/${value}`

  let url: URL
  try {
    url = new URL(value, 'https://sehamlatino.invalid')
  } catch {
    return null
  }

  if (url.username || url.password || url.host !== 'sehamlatino.invalid') return null
  if (!ALLOWED_PATHS.has(url.pathname) && !GIFT_LANDING_PATH.test(url.pathname)) return null

  // Drop query/hash for continue destinations (course slug is implied by checkout page).
  return url.pathname
}

export function resolveOAuthLandingPath(
  candidate: string | null | undefined,
  localeIsEn = false,
): string {
  const safe = sanitizeOAuthContinuePath(candidate)
  if (safe) return safe
  return localeIsEn ? '/en/account.html' : DEFAULT_OAUTH_LANDING
}
