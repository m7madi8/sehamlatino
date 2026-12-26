import { clientRateLimitKey } from '@/lib/rate-limit'
import { checkPgRateLimit, type RateLimitResult } from '@/lib/rate-limit-pg'

/** Public Hyp return handler — per IP (abuse). */
export const HYP_RETURN_IP_LIMIT = 90
export const HYP_RETURN_IP_WINDOW_MS = 15 * 60_000

/** Per order reference — caps VERIFY work from repeated redirect replays. */
export const HYP_RETURN_ORDER_LIMIT = 45
export const HYP_RETURN_ORDER_WINDOW_MS = 60 * 60_000

export type HypReturnRateLimitOutcome =
  | { allowed: true }
  | { allowed: false; bucket: 'ip' | 'order'; retryAfterSec: number }

export async function checkHypReturnPublicRateLimits(
  request: Request,
  orderReference: string | null,
): Promise<HypReturnRateLimitOutcome> {
  const ipKey = `hyp-return:ip:${clientRateLimitKey(request, 'hyp-return')}`
  const ip = await checkPgRateLimit(ipKey, HYP_RETURN_IP_LIMIT, HYP_RETURN_IP_WINDOW_MS)
  if (!ip.allowed) {
    return { allowed: false, bucket: 'ip', retryAfterSec: ip.retryAfterSec ?? 60 }
  }

  if (orderReference) {
    const orderKey = `hyp-return:order:${orderReference.trim().toUpperCase()}`
    const order = await checkPgRateLimit(orderKey, HYP_RETURN_ORDER_LIMIT, HYP_RETURN_ORDER_WINDOW_MS)
    if (!order.allowed) {
      return { allowed: false, bucket: 'order', retryAfterSec: order.retryAfterSec ?? 60 }
    }
  }

  return { allowed: true }
}

export async function peekHypReturnOrderRateLimit(
  orderReference: string,
): Promise<RateLimitResult> {
  const orderKey = `hyp-return:order:${orderReference.trim().toUpperCase()}`
  return checkPgRateLimit(orderKey, HYP_RETURN_ORDER_LIMIT, HYP_RETURN_ORDER_WINDOW_MS)
}