type Bucket = {
  count: number
  resetAt: number
}

const buckets = new Map<string, Bucket>()

/**
 * In-memory rate limiter (single Node process only).
 * Replace with Redis / edge limiting before multi-instance production.
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now()
  const bucket = buckets.get(key)

  if (!bucket || now >= bucket.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return { allowed: true }
  }

  if (bucket.count >= limit) {
  const retryAfterSec = Math.ceil((bucket.resetAt - now) / 1000)
    return { allowed: false, retryAfterSec }
  }

  bucket.count += 1
  return { allowed: true }
}

export function clientRateLimitKey(request: Request, action: string): string {
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown'
  return `${action}:${ip}`
}