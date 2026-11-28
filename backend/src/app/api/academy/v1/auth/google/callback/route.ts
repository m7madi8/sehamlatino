import { randomBytes } from 'crypto'

import { loginStudentWithCookie } from '@/lib/academy-auth'
import { jsonError } from '@/lib/api-response'
import { STUDENTS_COLLECTION } from '@/lib/constants'
import { getEnv } from '@/lib/env'
import { exchangeGoogleCode, getGoogleOAuthConfig } from '@/lib/google-oauth'
import { getPayloadInstance } from '@/lib/payload-proxy'
import { checkRateLimit, clientRateLimitKey } from '@/lib/rate-limit'
import { recordSecurityAudit } from '@/services/audit-log'

export const dynamic = 'force-dynamic'

const OAUTH_COOKIE = 'seham-oauth-pkce'
const STATE_COOKIE = 'seham-oauth-state'

function parseCookie(header: string | null, name: string): string | null {
  if (!header) return null
  const match = header
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
  return match ? decodeURIComponent(match.split('=')[1] ?? '') : null
}

export async function GET(request: Request) {
  const config = getGoogleOAuthConfig()
  if (!config) {
    return jsonError('Google sign-in is not available.', 503, 'oauth_unavailable')
  }

  const limit = checkRateLimit(clientRateLimitKey(request, 'google-callback'), 30, 15 * 60 * 1000)
  if (!limit.allowed) {
    return jsonError('Too many requests.', 429, 'rate_limited', { retryAfterSec: limit.retryAfterSec })
  }

  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')
  const cookieHeader = request.headers.get('cookie')
  const savedState = parseCookie(cookieHeader, STATE_COOKIE)
  const verifier = parseCookie(cookieHeader, OAUTH_COOKIE)

  if (!code || !state || !savedState || state !== savedState || !verifier) {
    return jsonError('Invalid OAuth state.', 400, 'oauth_state_invalid')
  }

  let profile
  try {
    profile = await exchangeGoogleCode(code, verifier, config)
  } catch {
    return jsonError('Google authentication failed.', 401, 'oauth_failed')
  }

  const email = profile.email?.toLowerCase().trim()
  if (!email) {
    return jsonError('Google authentication failed.', 401, 'oauth_failed')
  }

  const payload = await getPayloadInstance()

  const byGoogle = await payload.find({
    collection: STUDENTS_COLLECTION,
    where: { googleSubject: { equals: profile.sub } },
    limit: 1,
    overrideAccess: true,
  })

  let studentId = byGoogle.docs[0]?.id

  if (!studentId) {
    const byEmail = await payload.find({
      collection: STUDENTS_COLLECTION,
      where: { email: { equals: email } },
      limit: 1,
      overrideAccess: true,
    })
    const existing = byEmail.docs[0]

    if (existing) {
      if (existing.googleSubject && existing.googleSubject !== profile.sub) {
        return jsonError('Account linking is not allowed for this email.', 409, 'oauth_link_denied')
      }
      if (!existing.googleSubject) {
        return jsonError(
          'An account already exists for this email. Sign in with email and password first.',
          409,
          'oauth_link_required',
        )
      }
      studentId = existing.id
    } else {
      const created = await payload.create({
        collection: STUDENTS_COLLECTION,
        data: {
          firstName: 'Student',
          lastName: 'Account',
          email,
          password: randomBytes(32).toString('base64url'),
          googleSubject: profile.sub,
          accountStatus: 'active',
        },
        overrideAccess: true,
      })
      studentId = created.id
      await payload.update({
        collection: STUDENTS_COLLECTION,
        id: created.id,
        data: { _verified: true } as unknown as Record<string, unknown>,
        overrideAccess: true,
      })
      await recordSecurityAudit(payload, 'student_registered', {
        actorType: 'student',
        actorId: studentId,
        subjectType: 'student',
        subjectId: studentId,
        metadata: { provider: 'google' },
      })
    }
  }

  const student = await payload.findByID({
    collection: STUDENTS_COLLECTION,
    id: studentId,
    overrideAccess: true,
  })

  if (student.accountStatus === 'suspended') {
    return jsonError('Account is not active.', 403, 'account_suspended')
  }

  const tempPassword = randomBytes(16).toString('base64url')
  await payload.update({
    collection: STUDENTS_COLLECTION,
    id: student.id,
    data: { password: tempPassword },
    overrideAccess: true,
  })

  const { response } = await loginStudentWithCookie(payload, request, student.email, tempPassword)

  await recordSecurityAudit(payload, 'oauth_login', {
    actorType: 'student',
    actorId: student.id,
    metadata: { provider: 'google' },
  })

  const clearCookies = [
    `${OAUTH_COOKIE}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax`,
    `${STATE_COOKIE}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax`,
  ]

  const { FRONTEND_URL } = getEnv()
  const redirect = `${FRONTEND_URL}/account.html`

  const headers = new Headers()
  headers.set('Location', redirect)
  const sessionCookie = response.headers.get('Set-Cookie')
  if (sessionCookie) headers.append('Set-Cookie', sessionCookie)
  for (const cookie of clearCookies) headers.append('Set-Cookie', cookie)

  return new Response(null, { status: 302, headers })
}