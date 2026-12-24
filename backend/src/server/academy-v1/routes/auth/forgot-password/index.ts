import { jsonError, jsonOk } from '@/lib/api-response'
import { STUDENTS_COLLECTION } from '@/lib/constants'
import { normalizeEmail, isValidEmail } from '@/lib/normalize-email'
import { buildAuthRequest } from '@/lib/academy-auth'
import { getPayloadInstance } from '@/lib/payload-proxy'
import { checkRateLimit, clientRateLimitKey } from '@/lib/rate-limit'
import { isOriginAllowed } from '@/lib/request-security'

export const dynamic = 'force-dynamic'

const GENERIC_MSG =
  'If an account exists for this email, password reset instructions have been sent.'

export async function POST(request: Request) {
  if (!isOriginAllowed(request)) {
    return jsonError('Origin not allowed.', 403, 'cors_forbidden')
  }

  const limit = checkRateLimit(clientRateLimitKey(request, 'forgot'), 5, 60 * 60 * 1000)
  if (!limit.allowed) {
    return jsonError('Too many requests.', 429, 'rate_limited', { retryAfterSec: limit.retryAfterSec })
  }

  const body = (await request.json().catch(() => ({}))) as { email?: string }
  const email = body.email ? normalizeEmail(body.email) : ''

  if (!isValidEmail(email)) {
    return jsonOk({ message: GENERIC_MSG })
  }

  const payload = await getPayloadInstance()
  const req = await buildAuthRequest(payload, request)

  try {
    await payload.forgotPassword({
      collection: STUDENTS_COLLECTION,
      data: { email },
      req,
    })
  } catch {
    // Prevent enumeration — always return generic success
  }

  return jsonOk({ message: GENERIC_MSG })
}