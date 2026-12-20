import { resolveStudentFromRequest } from '@/lib/academy-request'
import { jsonError, jsonOk } from '@/lib/api-response'
import { parseCatalogLocale } from '@/lib/catalog-locale'
import {
  formatClearGiftRedeemSessionCookie,
  readGiftRedeemSessionFromHeaders,
} from '@/lib/gift-redeem-session'
import { getPayloadInstance } from '@/lib/payload-proxy'
import { checkPgRateLimit, studentActionRateLimitKey } from '@/lib/rate-limit-pg'
import { isOriginAllowed } from '@/lib/request-security'
import { EntitlementError, assertActiveStudent } from '@/services/entitlement'
import { loadVoucherForRedeemSession } from '@/services/gift-landing'
import { enqueueGiftRedemptionConfirmation } from '@/services/gift-notifications'
import { GiftRedemptionError, redeemGiftVoucher } from '@/services/gift-redemption'

export const dynamic = 'force-dynamic'

const PRIVATE_CACHE = 'private, no-store, max-age=0'

/**
 * Non-sensitive probe so the redeem page can offer "redeem your gift" without a typed code.
 * Reveals nothing beyond what the cookie holder already saw on the landing page.
 */
export async function GET(request: Request) {
  const session = readGiftRedeemSessionFromHeaders(request.headers)
  if (!session) return jsonOk({ session: false }, 200, { 'Cache-Control': PRIVATE_CACHE })

  const locale = parseCatalogLocale(request)
  const voucher = await loadVoucherForRedeemSession(session, locale)
  if (!voucher) {
    const res = jsonOk({ session: false }, 200, { 'Cache-Control': PRIVATE_CACHE })
    res.headers.append('Set-Cookie', formatClearGiftRedeemSessionCookie())
    return res
  }
  return jsonOk(
    {
      session: true,
      gift: {
        title: voucher.title,
        recipientName: voucher.recipientName,
        senderName: voucher.senderName,
        fulfillmentMode: voucher.fulfillmentMode,
        amountMinor: voucher.price?.amountMinor ?? null,
        currency: voucher.price?.currency ?? null,
        displayPrice: voucher.price?.displayPrice ?? null,
      },
    },
    200,
    { 'Cache-Control': PRIVATE_CACHE },
  )
}

/** Redeems the gift bound to the signed `seham-gift-redeem` cookie — the client never sends the code. */
export async function POST(request: Request) {
  if (!isOriginAllowed(request)) {
    return jsonError('Origin not allowed.', 403, 'cors_forbidden')
  }

  const session = readGiftRedeemSessionFromHeaders(request.headers)
  if (!session) {
    return jsonError('No gift is waiting to be redeemed in this browser.', 400, 'redeem_session_missing')
  }

  const locale = parseCatalogLocale(request)
  const payload = await getPayloadInstance()

  try {
    const student = await resolveStudentFromRequest(payload, request)
    const active = await assertActiveStudent(student)

    const rate = await checkPgRateLimit(
      studentActionRateLimitKey(active.id, 'gift_redeem'),
      20,
      10 * 60 * 1000,
    )
    if (!rate.allowed) {
      return Response.json(
        { error: 'Too many redemption attempts. Please wait and try again.', code: 'rate_limited' },
        {
          status: 429,
          headers: {
            'Cache-Control': 'no-store',
            'Retry-After': String(rate.retryAfterSec ?? 60),
          },
        },
      )
    }

    const voucher = await loadVoucherForRedeemSession(session, locale)
    if (!voucher) {
      const res = jsonError('This gift link is no longer valid.', 410, 'redeem_session_invalid')
      res.headers.append('Set-Cookie', formatClearGiftRedeemSessionCookie())
      return res
    }

    try {
      const result = await redeemGiftVoucher(payload, active, voucher.code)

      await enqueueGiftRedemptionConfirmation(payload, {
        voucherId: result.voucherId,
        studentId: active.id,
        studentEmail: active.email,
        courseSlug: result.courseSlug,
        enrollmentId: result.enrollmentId,
        locale,
      })

      const res = jsonOk(
        {
          redemption: {
            status: result.status,
            fulfillmentMode: result.fulfillmentMode,
            courseSlug: result.courseSlug,
            message: result.message,
          },
        },
        200,
        { 'Cache-Control': PRIVATE_CACHE },
      )
      res.headers.append('Set-Cookie', formatClearGiftRedeemSessionCookie())
      return res
    } catch (err) {
      if (err instanceof GiftRedemptionError) {
        const res = jsonError(err.message, err.status, err.code)
        // Every redemption failure is terminal for this voucher binding.
        res.headers.append('Set-Cookie', formatClearGiftRedeemSessionCookie())
        return res
      }
      throw err
    }
  } catch (err) {
    if (err instanceof EntitlementError) return jsonError(err.message, err.status, err.code)
    throw err
  }
}
