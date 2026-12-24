import { jsonError, jsonOk } from '@/lib/api-response'
import { parseCatalogLocale } from '@/lib/catalog-locale'
import { getPayloadInstance } from '@/lib/payload-proxy'
import { clientRateLimitKey } from '@/lib/rate-limit'
import { checkPgRateLimit } from '@/lib/rate-limit-pg'
import { isOriginAllowed } from '@/lib/request-security'
import {
  RegistrationRequestError,
  submitRegistrationRequest,
} from '@/services/registration-requests'

export const dynamic = 'force-dynamic'

type Body = {
  serviceKind?: string
  serviceSlug?: string
  fullName?: string
  email?: string
  whatsappCountryCode?: string
  whatsappNationalNumber?: string
  location?: string
  gender?: string
  customerNotes?: string
  promoCode?: string
  honeypot?: string
  finalPriceMinor?: number
  status?: string
}

export async function POST(request: Request) {
  if (!isOriginAllowed(request)) {
    return jsonError('Origin not allowed.', 403, 'cors_forbidden')
  }

  const limit = await checkPgRateLimit(
    clientRateLimitKey(request, 'registration_request'),
    8,
    15 * 60 * 1000,
  )
  if (!limit.allowed) {
    return jsonError('Too many requests.', 429, 'rate_limited', { retryAfterSec: limit.retryAfterSec })
  }

  const body = (await request.json().catch(() => ({}))) as Body
  if (body.finalPriceMinor != null || body.status) {
    return jsonError('Client cannot set pricing or status.', 400, 'forbidden_fields')
  }

  const locale = parseCatalogLocale(request)
  const idempotencyKey = request.headers.get('Idempotency-Key') ?? undefined
  const payload = await getPayloadInstance()

  try {
    const result = await submitRegistrationRequest(payload, {
      serviceKind: body.serviceKind ?? '',
      serviceSlug: body.serviceSlug ?? '',
      fullName: body.fullName ?? '',
      email: body.email ?? '',
      whatsappCountryCode: body.whatsappCountryCode ?? '',
      whatsappNationalNumber: body.whatsappNationalNumber ?? '',
      location: body.location ?? '',
      gender: body.gender ?? '',
      customerNotes: body.customerNotes,
      promoCode: body.promoCode,
      preferredLocale: locale,
      idempotencyKey,
      honeypot: body.honeypot,
    })

    return jsonOk(
      {
        message:
          locale === 'en'
            ? 'Thank you. We received your registration request.'
            : 'شكرًا لك. استلمنا طلب التسجيل وسنراجعه قريبًا.',
        requestReference: result.requestReference,
        status: result.status,
      },
      201,
    )
  } catch (err) {
    if (err instanceof RegistrationRequestError) {
      return jsonError(err.message, err.status, err.code)
    }
    throw err
  }
}