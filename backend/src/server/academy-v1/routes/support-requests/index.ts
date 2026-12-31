import { jsonError, jsonOk } from '@/lib/api-response'
import { parseCatalogLocale } from '@/lib/catalog-locale'
import { clientRateLimitKey } from '@/lib/rate-limit'
import { checkPgRateLimit } from '@/lib/rate-limit-pg'
import { isOriginAllowed } from '@/lib/request-security'
import {
  parseSupportRequestBody,
  SupportRequestSchemaError,
} from '@/lib/support-request-schema'
import {
  submitSupportRequest,
  SupportRequestError,
} from '@/services/support-requests'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  if (!isOriginAllowed(request)) {
    return jsonError('Origin not allowed.', 403, 'cors_forbidden')
  }

  const limit = await checkPgRateLimit(
    clientRateLimitKey(request, 'support_request'),
    6,
    15 * 60 * 1000,
  )
  if (!limit.allowed) {
    return jsonError('Too many requests.', 429, 'rate_limited', { retryAfterSec: limit.retryAfterSec })
  }

  const rawBody = await request.json().catch(() => null)
  const locale = parseCatalogLocale(request)
  const idempotencyKey = request.headers.get('Idempotency-Key') ?? undefined

  try {
    const body = parseSupportRequestBody(rawBody)
    const result = await submitSupportRequest({
      fullName: body.fullName,
      email: body.email,
      message: body.message,
      category: body.category,
      whatsappE164: body.whatsappE164,
      preferredLocale: locale,
      honeypot: body.honeypot,
      idempotencyKey,
    })

    return jsonOk(
      {
        message:
          locale === 'en'
            ? 'Thank you. We received your support request and will reply by email.'
            : 'شكرًا لك. استلمنا طلب الدعم وسنردّ عليكِ بالبريد.',
        requestReference: result.requestReference,
        accepted: true,
        providerReference: result.providerReference,
      },
      201,
    )
  } catch (err) {
    if (err instanceof SupportRequestSchemaError) {
      return jsonError(err.message, err.status, err.code)
    }
    if (err instanceof SupportRequestError) {
      return jsonError(err.message, err.status, err.code)
    }
    throw err
  }
}