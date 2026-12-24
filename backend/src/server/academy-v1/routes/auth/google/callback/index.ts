import { randomBytes } from 'crypto'

import { issueStudentSessionCookie } from '@/lib/academy-auth'
import { resolveStudentFromRequest } from '@/lib/academy-request'
import { jsonError } from '@/lib/api-response'
import { STUDENTS_COLLECTION } from '@/lib/constants'
import { getEnv } from '@/lib/env'
import { exchangeGoogleCode, getGoogleOAuthConfig, oauthTokensEqual } from '@/lib/google-oauth'
import { googleProfileFill, namesFromGoogleProfile, sanitizeGooglePictureUrl } from '@/lib/google-profile'
import { normalizeEmail } from '@/lib/normalize-email'
import {
  OAUTH_PKCE_COOKIE,
  OAUTH_STATE_COOKIE,
  clearOAuthCookie,
} from '@/lib/oauth-cookies'
import { OAUTH_NEXT_COOKIE, resolveOAuthLandingPath } from '@/lib/oauth-continue'
import { getPayloadInstance } from '@/lib/payload-proxy'
import { checkRateLimit, clientRateLimitKey } from '@/lib/rate-limit'
import { recordSecurityAudit } from '@/services/audit-log'
import type { Student } from '@/payload-types'

export const dynamic = 'force-dynamic'

function parseCookie(header: string | null, name: string): string | null {
  if (!header) return null
  const match = header
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
  if (!match) return null
  const raw = match.slice(name.length + 1)
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

function clearOAuthCookies(headers: Headers) {
  headers.append('Set-Cookie', clearOAuthCookie(OAUTH_PKCE_COOKIE))
  headers.append('Set-Cookie', clearOAuthCookie(OAUTH_STATE_COOKIE))
  headers.append('Set-Cookie', clearOAuthCookie(OAUTH_NEXT_COOKIE))
}

function oauthErrorRedirect(code: string, continuePath?: string | null): Response {
  const { FRONTEND_URL } = getEnv()
  const landing = resolveOAuthLandingPath(continuePath)
  const target = new URL(landing.replace(/^\//, ''), `${FRONTEND_URL}/`)
  target.searchParams.set('auth_error', code)
  const headers = new Headers({ Location: target.toString() })
  clearOAuthCookies(headers)
  return new Response(null, { status: 302, headers })
}

async function finishOAuthLogin(student: Student, continuePath: string | null): Promise<Response> {
  const payload = await getPayloadInstance()
  const session = await issueStudentSessionCookie(payload, student)
  if (!session) {
    return oauthErrorRedirect('account_suspended', continuePath)
  }

  await recordSecurityAudit(payload, 'oauth_login', {
    actorType: 'student',
    actorId: student.id,
    metadata: { provider: 'google' },
  })

  const { FRONTEND_URL } = getEnv()
  const landing = resolveOAuthLandingPath(continuePath)
  const redirect = new URL(landing.replace(/^\//, ''), `${FRONTEND_URL}/`).toString()
  const headers = new Headers()
  headers.set('Location', redirect)
  headers.append('Set-Cookie', session.cookie)
  clearOAuthCookies(headers)

  return new Response(null, { status: 302, headers })
}

export async function GET(request: Request) {
  const config = getGoogleOAuthConfig()
  if (!config) {
    return jsonError('Google sign-in is not available.', 503, 'oauth_unavailable')
  }

  const limit = checkRateLimit(clientRateLimitKey(request, 'google-callback'), 30, 15 * 60 * 1000)
  if (!limit.allowed) {
    return oauthErrorRedirect('rate_limited', null)
  }

  const url = new URL(request.url)
  const oauthError = url.searchParams.get('error')
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')
  const cookieHeader = request.headers.get('cookie')
  const savedState = parseCookie(cookieHeader, OAUTH_STATE_COOKIE)
  const verifier = parseCookie(cookieHeader, OAUTH_PKCE_COOKIE)
  const continuePath = parseCookie(cookieHeader, OAUTH_NEXT_COOKIE)

  if (oauthError === 'access_denied' || oauthError === 'user_cancelled' || oauthError === 'consent_required') {
    return oauthErrorRedirect('oauth_canceled', continuePath)
  }

  if (!code || !state || !savedState || !verifier || !oauthTokensEqual(state, savedState)) {
    return oauthErrorRedirect('oauth_state_invalid', continuePath)
  }

  let profile
  try {
    profile = await exchangeGoogleCode(code, verifier, config)
  } catch (err) {
    const isDev = getEnv().APP_ENV === 'development'
    if (isDev) {
      const hint = err instanceof Error ? err.message : String(err)
      console.error('[academy/google/callback] token exchange or verify failed:', hint)
    }
    return oauthErrorRedirect('oauth_failed', continuePath)
  }

  const email = profile.email ? normalizeEmail(profile.email) : ''
  if (!email) {
    if (getEnv().APP_ENV === 'development') {
      console.error('[academy/google/callback] Google profile missing email', {
        sub: profile.sub,
        email_verified: profile.email_verified,
      })
    }
    return oauthErrorRedirect('oauth_failed', continuePath)
  }

  const payload = await getPayloadInstance()

  const byGoogle = await payload.find({
    collection: STUDENTS_COLLECTION,
    where: { googleSubject: { equals: profile.sub } },
    limit: 1,
    overrideAccess: true,
  })

  let student = (byGoogle.docs[0] as Student | undefined) ?? null

  if (!student) {
    const byEmail = await payload.find({
      collection: STUDENTS_COLLECTION,
      where: { email: { equals: email } },
      limit: 1,
      overrideAccess: true,
    })
    const existing = byEmail.docs[0] as Student | undefined

    if (existing) {
      if (existing.googleSubject && existing.googleSubject !== profile.sub) {
        return oauthErrorRedirect('oauth_link_denied', continuePath)
      }

      if (!existing.googleSubject) {
        const sessionStudent = await resolveStudentFromRequest(payload, request)
        const sessionEmail = sessionStudent?.email ? normalizeEmail(sessionStudent.email) : ''
        const canLink =
          Boolean(sessionStudent) &&
          sessionStudent!.id === existing.id &&
          sessionEmail === email

        if (!canLink) {
          return oauthErrorRedirect('oauth_link_required', continuePath)
        }

        // Field-level update access denies googleSubject for API callers; Local DB write + reload.
        await payload.db.updateOne({
          collection: STUDENTS_COLLECTION,
          where: { id: { equals: existing.id } },
          data: { googleSubject: profile.sub },
        })
        student = (await payload.findByID({
          collection: STUDENTS_COLLECTION,
          id: existing.id,
          overrideAccess: true,
        })) as Student
      } else {
        student = existing
      }
    } else {
      const names = namesFromGoogleProfile(profile)
      const picture = sanitizeGooglePictureUrl(profile.picture)
      const created = await payload.create({
        collection: STUDENTS_COLLECTION,
        data: {
          firstName: names.firstName,
          lastName: names.lastName,
          email,
          password: randomBytes(32).toString('base64url'),
          accountStatus: 'active',
        },
        overrideAccess: true,
      })
      // googleSubject is field-create denied — persist via direct DB write (same as link flow).
      await payload.db.updateOne({
        collection: STUDENTS_COLLECTION,
        where: { id: { equals: created.id } },
        data: {
          googleSubject: profile.sub,
          _verified: true,
          ...(picture ? { avatarUrl: picture } : {}),
        },
      })
      student = (await payload.findByID({
        collection: STUDENTS_COLLECTION,
        id: created.id,
        overrideAccess: true,
      })) as Student

      await recordSecurityAudit(payload, 'student_registered', {
        actorType: 'student',
        actorId: student.id,
        subjectType: 'student',
        subjectId: student.id,
        metadata: { provider: 'google' },
      })
    }
  }

  if (student.accountStatus === 'suspended') {
    return oauthErrorRedirect('account_suspended', continuePath)
  }

  const names = namesFromGoogleProfile(profile)
  const picture = sanitizeGooglePictureUrl(profile.picture)
  const fill = googleProfileFill(student, names, picture)
  if (Object.keys(fill).length > 0) {
    await payload.db.updateOne({
      collection: STUDENTS_COLLECTION,
      where: { id: { equals: student.id } },
      data: fill,
    })
    student = (await payload.findByID({
      collection: STUDENTS_COLLECTION,
      id: student.id,
      overrideAccess: true,
    })) as Student
  }

  return finishOAuthLogin(student, continuePath)
}
