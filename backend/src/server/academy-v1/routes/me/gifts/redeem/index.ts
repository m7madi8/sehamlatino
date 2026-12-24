import { jsonError, jsonOk } from '@/lib/api-response'
import { checkPgRateLimit, studentActionRateLimitKey } from '@/lib/rate-limit-pg'
import { resolveStudentFromRequest } from '@/lib/academy-request'
import { EntitlementError, assertActiveStudent } from '@/services/entitlement'
import { GiftRedemptionError, redeemGiftVoucher } from '@/services/gift-redemption'
import { enqueueGiftRedemptionConfirmation } from '@/services/gift-notifications'
import { getPayloadInstance } from '@/lib/payload-proxy'
import { parseCatalogLocale } from '@/lib/catalog-locale'

export const dynamic = 'force-dynamic'

const PRIVATE_CACHE = 'private, no-store, max-age=0'

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { code?: string }
  const code = body.code?.trim()
  if (!code) return jsonError('Gift code is required.', 400, 'validation_error')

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
        {
          error: 'Too many redemption attempts. Please wait and try again.',
          code: 'rate_limited',
        },
        {
          status: 429,
          headers: {
            'Cache-Control': 'no-store',
            'Retry-After': String(rate.retryAfterSec ?? 60),
          },
        },
      )
    }

    const result = await redeemGiftVoucher(payload, active, code)

    await enqueueGiftRedemptionConfirmation(payload, {
      voucherId: result.voucherId,
      studentId: active.id,
      studentEmail: active.email,
      courseSlug: result.courseSlug,
      enrollmentId: result.enrollmentId,
      locale,
    })

    return jsonOk(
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
  } catch (err) {
    if (err instanceof GiftRedemptionError) {
      return jsonError(err.message, err.status, err.code)
    }
    if (err instanceof EntitlementError) {
      return jsonError(err.message, err.status, err.code)
    }
    throw err
  }
}
