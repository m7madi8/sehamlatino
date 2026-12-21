import type { Payload, PayloadRequest } from 'payload'
import { getFieldsToSign, jwtSign } from 'payload'
import { generateCookie, generateExpiredPayloadCookie, generatePayloadCookie } from 'payload/shared'

import {
  STUDENT_COOKIE_PREFIX,
  STUDENT_SESSION_RENEW_IF_REMAINING_LT_SECONDS,
  STUDENT_SESSION_TTL_SECONDS,
  STUDENTS_COLLECTION,
} from '@/lib/constants'
import { getStudentSessionToken } from '@/lib/student-auth-cookie'
import { decodeJwt } from 'jose'
import { AUTH_GENERIC_MSG } from '@/lib/api-response'
import { toStudentPublic } from '@/lib/student-dto'
import type { Student } from '@/payload-types'

/** Persistent session cookies: Payload sets Expires; browsers also accept Max-Age. */
export function finalizeStudentSessionCookie(
  setCookie: string,
  tokenExpirationSec: number = STUDENT_SESSION_TTL_SECONDS,
): string {
  if (!/;\s*Max-Age=/i.test(setCookie)) {
    return `${setCookie}; Max-Age=${tokenExpirationSec}`
  }
  return setCookie
}

export function headersFromRequest(request: Request): Headers {
  return request.headers
}

export async function buildAuthRequest(payload: Payload, request: Request): Promise<PayloadRequest> {
  const headers: Record<string, string> = {}
  request.headers.forEach((value, key) => {
    headers[key] = value
  })

  return {
    payload,
    headers,
    user: null,
    context: {},
    t: (key: string) => key,
    i18n: { t: (key: string) => key },
    query: {},
    routeParams: {},
  } as unknown as PayloadRequest
}

export async function loginStudentWithCookie(
  payload: Payload,
  request: Request,
  email: string,
  password: string,
): Promise<{ response: Response; student: Student | null }> {
  const collection = payload.collections[STUDENTS_COLLECTION].config
  void request
  try {
    const result = await payload.login({
      collection: STUDENTS_COLLECTION,
      data: { email, password },
    })

    if (!result.token) {
      return {
        response: Response.json({ error: AUTH_GENERIC_MSG }, { status: 401 }),
        student: null,
      }
    }

    const cookie = finalizeStudentSessionCookie(
      generatePayloadCookie({
        collectionAuthConfig: collection.auth,
        cookiePrefix: STUDENT_COOKIE_PREFIX,
        token: result.token,
      }),
      typeof collection.auth.tokenExpiration === 'number'
        ? collection.auth.tokenExpiration
        : STUDENT_SESSION_TTL_SECONDS,
    )

    const student = result.user as Student
    if (student.accountStatus === 'suspended') {
      return {
        response: Response.json({ error: 'Account is not active.' }, { status: 403 }),
        student: null,
      }
    }

    return {
      response: Response.json(
        { student: toStudentPublic(student) },
        {
          status: 200,
          headers: {
            'Set-Cookie': cookie,
            'Cache-Control': 'no-store',
          },
        },
      ),
      student,
    }
  } catch {
    return {
      response: Response.json({ error: AUTH_GENERIC_MSG }, { status: 401 }),
      student: null,
    }
  }
}

/**
 * Issue a student session cookie without changing the account password.
 * Used by Google OAuth so linked password accounts keep working.
 */
export async function issueStudentSessionCookie(
  payload: Payload,
  student: Student,
): Promise<{ cookie: string; student: Student } | null> {
  if (student.accountStatus === 'suspended') return null

  const collection = payload.collections[STUDENTS_COLLECTION].config
  const fieldsToSign = getFieldsToSign({
    collectionConfig: collection,
    email: student.email,
    user: student,
  })

  // Payload jwtSign → jose SignJWT expects a string secret (it TextEncoder-encodes).
  // Passing a Uint8Array breaks signing; always normalize to string.
  const secret = String(payload.secret)

  const { token } = await jwtSign({
    fieldsToSign,
    secret,
    tokenExpiration: collection.auth.tokenExpiration,
  })

  const cookie = finalizeStudentSessionCookie(
    generatePayloadCookie({
      collectionAuthConfig: collection.auth,
      cookiePrefix: STUDENT_COOKIE_PREFIX,
      token,
    }),
    typeof collection.auth.tokenExpiration === 'number'
      ? collection.auth.tokenExpiration
      : STUDENT_SESSION_TTL_SECONDS,
  )

  await payload.db.updateOne({
    collection: STUDENTS_COLLECTION,
    where: { id: { equals: student.id } },
    data: { lastLoginAt: new Date().toISOString() },
  })

  return { cookie, student }
}

export function logoutStudentCookie(payload: Payload): string {
  return logoutStudentClearCookies(payload)[0]!
}

/** Mirror Payload generateExpiredPayloadCookie; domain omitted → host-only Set-Cookie. */
function buildExpiredStudentTokenCookie(options: {
  domain?: string
  sameSite?: 'Lax' | 'None' | 'Strict' | boolean
  secure?: boolean
}): string {
  const sameSite =
    typeof options.sameSite === 'string'
      ? options.sameSite
      : options.sameSite
        ? 'Strict'
        : undefined
  return generateCookie<false>({
    name: `${STUDENT_COOKIE_PREFIX}-token`,
    domain: options.domain,
    expires: new Date(Date.now() - 1000),
    httpOnly: true,
    path: '/',
    returnCookieAsObject: false,
    sameSite,
    secure: options.secure,
  })
}

/**
 * Expire every variant of the student session cookie browsers may hold
 * (shared Domain attribute and legacy host-only on the current host).
 */
export function logoutStudentClearCookies(payload: Payload): string[] {
  const collection = payload.collections[STUDENTS_COLLECTION].config
  const auth = collection.auth
  if (!auth) return []

  const withConfiguredDomain = generateExpiredPayloadCookie({
    collectionAuthConfig: auth,
    cookiePrefix: STUDENT_COOKIE_PREFIX,
  })
  const cookies = [withConfiguredDomain]

  const domain = auth.cookies?.domain
  if (domain && auth.cookies) {
    cookies.push(
      buildExpiredStudentTokenCookie({
        sameSite: auth.cookies.sameSite,
        secure: auth.cookies.secure,
      }),
    )
  }

  return cookies
}

/**
 * Extend an active session while the user is on the platform (sliding window).
 * Returns a fresh Set-Cookie when the JWT is within the renewal window.
 */
export async function maybeRenewStudentSessionCookie(
  payload: Payload,
  student: Student,
  request: Request,
): Promise<string | null> {
  const token = getStudentSessionToken(request.headers)
  if (!token) return null

  const collection = payload.collections[STUDENTS_COLLECTION].config
  const ttl =
    typeof collection.auth.tokenExpiration === 'number'
      ? collection.auth.tokenExpiration
      : STUDENT_SESSION_TTL_SECONDS

  let exp: number | undefined
  try {
    const claims = decodeJwt(token)
    exp = typeof claims.exp === 'number' ? claims.exp : undefined
  } catch {
    return null
  }
  if (exp == null) return null

  const now = Math.floor(Date.now() / 1000)
  const remaining = exp - now
  if (remaining <= 0) return null
  if (remaining > STUDENT_SESSION_RENEW_IF_REMAINING_LT_SECONDS) return null

  const session = await issueStudentSessionCookie(payload, student)
  return session?.cookie ?? null
}
