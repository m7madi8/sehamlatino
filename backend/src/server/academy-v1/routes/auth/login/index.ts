import { jsonError } from '@/lib/api-response'
import { loginStudentWithCookie } from '@/lib/academy-auth'
import { normalizeEmail, isValidEmail } from '@/lib/normalize-email'
import { getPayloadInstance } from '@/lib/payload-proxy'
import { checkRateLimit, clientRateLimitKey } from '@/lib/rate-limit'
import { isOriginAllowed } from '@/lib/request-security'
import { recordSecurityAudit } from '@/services/audit-log'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  if (!isOriginAllowed(request)) {
    return jsonError('Origin not allowed.', 403, 'cors_forbidden')
  }

  const limit = checkRateLimit(clientRateLimitKey(request, 'login'), 20, 15 * 60 * 1000)
  if (!limit.allowed) {
    return jsonError('Too many requests.', 429, 'rate_limited', { retryAfterSec: limit.retryAfterSec })
  }

  const body = (await request.json().catch(() => ({}))) as { email?: string; password?: string }
  const email = body.email ? normalizeEmail(body.email) : ''
  const password = body.password ?? ''

  if (!isValidEmail(email) || !password) {
    return jsonError('Invalid email or password.', 401, 'auth_failed')
  }

  const payload = await getPayloadInstance()
  const { response, student } = await loginStudentWithCookie(payload, request, email, password)

  if (student) {
    await recordSecurityAudit(payload, 'student_login', {
      actorType: 'student',
      actorId: student.id,
      subjectType: 'student',
      subjectId: student.id,
    })
  }

  return response
}