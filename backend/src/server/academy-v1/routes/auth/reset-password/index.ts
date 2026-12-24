import { jsonError, jsonOk } from '@/lib/api-response'
import { STUDENTS_COLLECTION } from '@/lib/constants'
import { validatePassword } from '@/lib/password-policy'
import { buildAuthRequest } from '@/lib/academy-auth'
import { getPayloadInstance } from '@/lib/payload-proxy'
import { checkRateLimit, clientRateLimitKey } from '@/lib/rate-limit'
import { isOriginAllowed } from '@/lib/request-security'
import { recordSecurityAudit } from '@/services/audit-log'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  if (!isOriginAllowed(request)) {
    return jsonError('Origin not allowed.', 403, 'cors_forbidden')
  }

  const limit = checkRateLimit(clientRateLimitKey(request, 'reset'), 10, 60 * 60 * 1000)
  if (!limit.allowed) {
    return jsonError('Too many requests.', 429, 'rate_limited', { retryAfterSec: limit.retryAfterSec })
  }

  const body = (await request.json().catch(() => ({}))) as {
    token?: string
    password?: string
  }

  if (!body.token || !body.password) {
    return jsonError('Invalid reset request.', 400, 'validation_error')
  }

  const passwordCheck = validatePassword(body.password)
  if (!passwordCheck.valid) {
    return jsonError(passwordCheck.message ?? 'Invalid password.', 400, 'weak_password')
  }

  const payload = await getPayloadInstance()
  const req = await buildAuthRequest(payload, request)

  try {
    const result = await payload.resetPassword({
      collection: STUDENTS_COLLECTION,
      data: {
        token: body.token,
        password: body.password,
      },
      overrideAccess: true,
      req,
    })

    const resetUserId =
      result.user && typeof result.user === 'object' && 'id' in result.user
        ? (result.user.id as number)
        : undefined
    if (resetUserId) {
      await recordSecurityAudit(payload, 'student_password_changed', {
        actorType: 'student',
        actorId: resetUserId,
        subjectType: 'student',
        subjectId: resetUserId,
      })
    }

    return jsonOk({ message: 'Password updated.' })
  } catch {
    return jsonError('Invalid or expired reset token.', 400, 'invalid_token')
  }
}