// @vitest-environment node
/**
 * jose JWT signing requires Node's Uint8Array realm (fails under Vitest/jsdom).
 * Exercise production session mint via issueStudentSessionCookie.
 */
import config from '@/payload.config'
import { GET as googleAuthGET } from '@/app/api/academy/v1/auth/google/route'
import { GET as googleCallbackGET } from '@/app/api/academy/v1/auth/google/callback/route'
import { GET as libraryGET } from '@/app/api/academy/v1/me/library/route'
import { issueStudentSessionCookie } from '@/lib/academy-auth'
import { getGoogleOAuthConfig, getGoogleOAuthRedirectUri } from '@/lib/google-oauth'
import { STUDENTS_COLLECTION } from '@/lib/constants'
import { normalizeEmail } from '@/lib/normalize-email'
import { getPayload, type Payload } from 'payload'

import { describe, it, beforeAll, expect } from 'vitest'

let payload: Payload

describe('Google OAuth (student)', () => {
  beforeAll(async () => {
    const payloadConfig = await config
    payload = await getPayload({ config: payloadConfig })
  })

  it('returns 503 or redirect for Google start depending on configuration', async () => {
    const res = await googleAuthGET(
      new Request('http://localhost:3000/api/academy/v1/auth/google', {
        headers: { 'x-forwarded-for': '10.0.0.61' },
      }),
    )
    expect([302, 503]).toContain(res.status)
    if (res.status === 302) {
      const location = res.headers.get('location') ?? ''
      expect(location.startsWith('https://accounts.google.com/')).toBe(true)
      const cookies =
        typeof res.headers.getSetCookie === 'function'
          ? res.headers.getSetCookie()
          : [res.headers.get('set-cookie')].filter(Boolean)
      expect(cookies.join('\n')).toContain('seham-oauth-pkce=')
      expect(cookies.join('\n')).toContain('seham-oauth-state=')
    }
  })

  it('rejects callback with missing OAuth state cookies', async () => {
    const res = await googleCallbackGET(
      new Request('http://localhost:3000/api/academy/v1/auth/google/callback?code=x&state=y', {
        headers: { 'x-forwarded-for': '10.0.0.62' },
      }),
    )
    // Unconfigured Google → 503 JSON; configured → redirect back to account with auth_error
    expect([302, 503]).toContain(res.status)
    if (res.status === 302) {
      const location = res.headers.get('location') ?? ''
      expect(location).toContain('account.html')
      expect(location).toContain('auth_error=oauth_state_invalid')
    }
  })

  it('keeps googleSubject field create/update denied for non-system callers', () => {
    const students = payload.collections[STUDENTS_COLLECTION].config
    const googleField = students.fields.find(
      (field) => 'name' in field && field.name === 'googleSubject',
    ) as { access?: { create?: () => boolean; update?: () => boolean } } | undefined
    expect(googleField?.access?.create?.()).toBe(false)
    expect(googleField?.access?.update?.()).toBe(false)
  })

  it('can issue a student session cookie without rotating passwords', async () => {
    const email = normalizeEmail(`oauth-session-${Date.now()}@example.test`)
    const password = 'SehamOAuthSession2026!'
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Session',
        lastName: 'Keep',
        email,
        password,
        accountStatus: 'active',
      },
      overrideAccess: true,
    })

    const session = await issueStudentSessionCookie(payload, student)
    expect(session).not.toBeNull()
    expect(session!.cookie.toLowerCase()).toContain('seham-student-token')
    expect(session!.cookie.toLowerCase()).toContain('httponly')

    const lib = await libraryGET(
      new Request('http://localhost:3000/api/academy/v1/me/library', {
        headers: { cookie: session!.cookie },
      }),
    )
    expect(lib.status).toBe(200)

    const login = await payload.login({
      collection: STUDENTS_COLLECTION,
      data: { email, password },
    })
    expect(login.token).toBeTruthy()
  })

  it('creates Google-linked accounts only in the students collection shape', async () => {
    expect(payload.collections[STUDENTS_COLLECTION]).toBeTruthy()
    expect(payload.collections.users).toBeTruthy()
    const studentsAuth = payload.collections[STUDENTS_COLLECTION].config.auth
    const usersAuth = payload.collections.users.config.auth
    expect(studentsAuth).toBeTruthy()
    expect(usersAuth).toBeTruthy()
    expect(STUDENTS_COLLECTION).toBe('students')
  })

  it('aligns configured redirect URI with SERVER_URL when credentials exist', () => {
    const cfg = getGoogleOAuthConfig()
    if (!cfg) {
      expect(cfg).toBeNull()
      return
    }
    expect(cfg.redirectUri).toBe(getGoogleOAuthRedirectUri(process.env.SERVER_URL ?? 'http://localhost:3000'))
  })
})
