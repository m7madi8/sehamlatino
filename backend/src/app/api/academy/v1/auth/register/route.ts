import { jsonError, jsonOk } from '@/lib/api-response'
import { STUDENTS_COLLECTION } from '@/lib/constants'
import { normalizeEmail, isValidEmail } from '@/lib/normalize-email'
import { validatePassword } from '@/lib/password-policy'
import { getPayloadInstance } from '@/lib/payload-proxy'
import { checkRateLimit, clientRateLimitKey } from '@/lib/rate-limit'
import { isOriginAllowed } from '@/lib/request-security'
import { recordSecurityAudit } from '@/services/audit-log'

export const dynamic = 'force-dynamic'

type RegisterBody = {
  firstName?: string
  lastName?: string
  email?: string
  password?: string
  preferredLanguage?: 'ar' | 'en'
  phone?: string
}

export async function POST(request: Request) {
  if (!isOriginAllowed(request)) {
    return jsonError('Origin not allowed.', 403, 'cors_forbidden')
  }

  const limit = checkRateLimit(clientRateLimitKey(request, 'register'), 8, 60 * 60 * 1000)
  if (!limit.allowed) {
    return jsonError('Too many requests.', 429, 'rate_limited', { retryAfterSec: limit.retryAfterSec })
  }

  const body = (await request.json().catch(() => ({}))) as RegisterBody
  const firstName = body.firstName?.trim()
  const lastName = body.lastName?.trim()
  const email = body.email ? normalizeEmail(body.email) : ''
  const password = body.password ?? ''

  if (!firstName || !lastName || !isValidEmail(email)) {
    return jsonError('Invalid registration data.', 400, 'validation_error')
  }

  const passwordCheck = validatePassword(password)
  if (!passwordCheck.valid) {
    return jsonError(passwordCheck.message ?? 'Invalid password.', 400, 'weak_password')
  }

  const payload = await getPayloadInstance()

  try {
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName,
        lastName,
        email,
        password,
        preferredLanguage: body.preferredLanguage ?? 'ar',
        phone: body.phone?.trim(),
        accountStatus: 'active',
      },
      overrideAccess: true,
    })

    await recordSecurityAudit(payload, 'student_registered', {
      actorType: 'student',
      actorId: student.id,
      subjectType: 'student',
      subjectId: student.id,
    })

    return jsonOk(
      {
        message: 'Registration successful. Check your email to verify your account before signing in.',
        studentId: student.id,
      },
      201,
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Registration failed'
    const errName = err && typeof err === 'object' && 'name' in err ? String(err.name) : ''
    const payloadMessage = err && typeof err === 'object' && 'message' in err ? String(err.message) : message
    const combined = `${errName} ${message} ${payloadMessage}`.toLowerCase()
    if (
      combined.includes('unique') ||
      combined.includes('duplicate') ||
      combined.includes('already')
    ) {
      return jsonError('Unable to complete registration.', 409, 'duplicate_email')
    }
    return jsonError('Unable to complete registration.', 400, 'registration_failed')
  }
}