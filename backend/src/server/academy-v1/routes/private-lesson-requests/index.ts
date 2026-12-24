import { jsonError, jsonOk } from '@/lib/api-response'
import { parseCatalogLocale } from '@/lib/catalog-locale'
import { getPayloadInstance } from '@/lib/payload-proxy'
import { clientRateLimitKey } from '@/lib/rate-limit'
import { checkPgRateLimit } from '@/lib/rate-limit-pg'
import { isOriginAllowed } from '@/lib/request-security'
import {
  PrivateLessonRequestError,
  submitPrivateLessonRequest,
} from '@/services/private-lesson-requests'

export const dynamic = 'force-dynamic'

type Body = {
  fullName?: string
  email?: string
  whatsappCountryCode?: string
  whatsappNationalNumber?: string
  offeringSlug?: string
  customerNotes?: string
  honeypot?: string
  finalPriceMinor?: number
  currency?: string
  status?: string
}

export async function POST(request: Request) {
  if (!isOriginAllowed(request)) {
    return jsonError('Origin not allowed.', 403, 'cors_forbidden')
  }

  const limit = await checkPgRateLimit(
    clientRateLimitKey(request, 'private_lesson_request'),
    6,
    15 * 60 * 1000,
  )
  if (!limit.allowed) {
    return jsonError('Too many requests.', 429, 'rate_limited', { retryAfterSec: limit.retryAfterSec })
  }

  const body = (await request.json().catch(() => ({}))) as Body
  if (body.finalPriceMinor != null || body.currency || body.status) {
    return jsonError('Client cannot set pricing or status.', 400, 'forbidden_fields')
  }

  const locale = parseCatalogLocale(request)
  const idempotencyKey = request.headers.get('Idempotency-Key') ?? undefined

  const payload = await getPayloadInstance()

  try {
    const result = await submitPrivateLessonRequest(payload, {
      fullName: body.fullName ?? '',
      email: body.email ?? '',
      whatsappCountryCode: body.whatsappCountryCode ?? '',
      whatsappNationalNumber: body.whatsappNationalNumber ?? '',
      offeringSlug: body.offeringSlug ?? '',
      customerNotes: body.customerNotes,
      preferredLocale: locale,
      idempotencyKey,
      honeypot: body.honeypot,
    })

    return jsonOk(
      {
        message:
          locale === 'en'
            ? 'Thank you. We received your request and will contact you soon.'
            : 'شكرًا لك. استلمنا طلبك وسنتواصل معك قريبًا.',
        requestReference: result.requestReference,
      },
      201,
    )
  } catch (err) {
    if (err instanceof PrivateLessonRequestError) {
      return jsonError(err.message, err.status, err.code)
    }
    throw err
  }
}