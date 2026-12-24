// @vitest-environment node
import config from '@/payload.config'
import { GET as meGET } from '@/server/academy-v1/routes/auth/me'
import { POST as loginPOST } from '@/server/academy-v1/routes/auth/login'
import { POST as logoutPOST } from '@/server/academy-v1/routes/auth/logout'
import { GET as libraryGET } from '@/server/academy-v1/routes/me/library'
import {
  finalizeStudentSessionCookie,
  issueStudentSessionCookie,
  maybeRenewStudentSessionCookie,
} from '@/lib/academy-auth'
import { resolveStudentCookieDomain } from '@/lib/cookie-domain'
import { STUDENT_SESSION_TTL_SECONDS, STUDENTS_COLLECTION } from '@/lib/constants'
import { isDeployedEnvironment } from '@/lib/app-env'
import { normalizeEmail } from '@/lib/normalize-email'
import { SignJWT } from 'jose'
import { getPayload, type Payload } from 'payload'

import { describe, it, beforeAll, expect } from 'vitest'

let payload: Payload

describe('Student session persistence', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  it('issues persistent cookies with HttpOnly, Path=/, Max-Age, and Expires', async () => {
    const email = normalizeEmail(`persist-cookie-${Date.now()}@example.test`)
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Persist',
        lastName: 'Cookie',
        email,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })

    const session = await issueStudentSessionCookie(payload, student)
    expect(session).not.toBeNull()
    const cookie = session!.cookie
    const lower = cookie.toLowerCase()
    expect(lower).toContain('seham-student-token=')
    expect(lower).toContain('httponly')
    expect(lower).toContain('path=/')
    expect(lower).toContain('samesite=lax')
    expect(lower).toMatch(/expires=/)
    expect(lower).toContain(`max-age=${STUDENT_SESSION_TTL_SECONDS}`)
    expect(STUDENTS_COLLECTION && payload.collections[STUDENTS_COLLECTION].config.auth?.tokenExpiration).toBe(
      STUDENT_SESSION_TTL_SECONDS,
    )
  })

  it('login route sets the same persistent cookie shape as OAuth issuance', async () => {
    const email = normalizeEmail(`persist-login-${Date.now()}@example.test`)
    const password = 'SehamTest2026!'
    await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Login',
        lastName: 'Persist',
        email,
        password,
        accountStatus: 'active',
      },
      overrideAccess: true,
    })

    const res = await loginPOST(
      new Request('http://localhost:3000/api/academy/v1/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          origin: process.env.FRONTEND_URL ?? 'http://localhost:3000',
        },
        body: JSON.stringify({ email, password }),
      }),
    )
    expect(res.status).toBe(200)
    const setCookie = (res.headers.get('set-cookie') ?? '').toLowerCase()
    expect(setCookie).toContain('seham-student-token=')
    expect(setCookie).toContain('httponly')
    expect(setCookie).toContain(`max-age=${STUDENT_SESSION_TTL_SECONDS}`)
  })

  it('keeps session valid across me and library after a simulated browser revisit', async () => {
    const email = normalizeEmail(`persist-visit-${Date.now()}@example.test`)
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Revisit',
        lastName: 'Student',
        email,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })

    const session = await issueStudentSessionCookie(payload, student)
    const cookie = session!.cookie

    const me = await meGET(
      new Request('http://localhost:3000/api/academy/v1/auth/me', {
        headers: { cookie },
      }),
    )
    expect(me.status).toBe(200)

    const lib = await libraryGET(
      new Request('http://localhost:3000/api/academy/v1/me/library', {
        headers: { cookie },
      }),
    )
    expect(lib.status).toBe(200)
  })

  it('renews cookies when remaining lifetime is inside the renewal window', async () => {
    const email = normalizeEmail(`persist-renew-${Date.now()}@example.test`)
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Renew',
        lastName: 'Soon',
        email,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })

    const secretKey = new TextEncoder().encode(payload.secret)
    const almostExpired = await new SignJWT({
      id: student.id,
      collection: STUDENTS_COLLECTION,
      email: student.email,
    })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setExpirationTime('3d')
      .sign(secretKey)

    const cookie = finalizeStudentSessionCookie(
      `seham-student-token=${almostExpired}; Path=/; HttpOnly; SameSite=Lax`,
      STUDENT_SESSION_TTL_SECONDS,
    )

    const renewed = await maybeRenewStudentSessionCookie(
      payload,
      student,
      new Request('http://localhost:3000/api/academy/v1/auth/me', {
        headers: { cookie },
      }),
    )
    expect(renewed).toBeTruthy()
    expect(renewed!.toLowerCase()).toContain(`max-age=${STUDENT_SESSION_TTL_SECONDS}`)

    const me = await meGET(
      new Request('http://localhost:3000/api/academy/v1/auth/me', {
        headers: { cookie },
      }),
    )
    expect(me.status).toBe(200)
    const renewedHeader = me.headers.get('set-cookie')
    expect(renewedHeader).toBeTruthy()
  })

  it('rejects expired session tokens', async () => {
    const email = normalizeEmail(`persist-expired-${Date.now()}@example.test`)
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Expired',
        lastName: 'Token',
        email,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })

    const secretKey = new TextEncoder().encode(payload.secret)
    const expired = await new SignJWT({
      id: student.id,
      collection: STUDENTS_COLLECTION,
      email: student.email,
    })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setExpirationTime('-1h')
      .sign(secretKey)

    const me = await meGET(
      new Request('http://localhost:3000/api/academy/v1/auth/me', {
        headers: { cookie: `seham-student-token=${expired}` },
      }),
    )
    expect(me.status).toBe(401)
  })

  it('logout clears the session cookie even when the JWT is already invalid', async () => {
    const res = await logoutPOST(
      new Request('http://localhost:3000/api/academy/v1/auth/logout', {
        method: 'POST',
        headers: {
          origin: process.env.FRONTEND_URL ?? 'http://localhost:3000',
          cookie: 'seham-student-token=not-a-valid-jwt',
        },
      }),
    )
    expect(res.status).toBe(200)
    const cleared = (res.headers.get('set-cookie') ?? '').toLowerCase()
    expect(cleared).toContain('seham-student-token=')
    expect(cleared).toMatch(/expires=|max-age=0/)
  })

  it('enables Secure cookies in deployed environments via collection auth config', () => {
    const studentsAuth = payload.collections[STUDENTS_COLLECTION].config.auth
    expect(studentsAuth?.cookies?.secure).toBe(isDeployedEnvironment('test'))
    expect(isDeployedEnvironment('production')).toBe(true)
    expect(isDeployedEnvironment('staging')).toBe(true)
  })

  it('shares inferred www/apex domain on student cookies when env lists both hosts', () => {
    const domain = resolveStudentCookieDomain({
      APP_ENV: 'production',
      DATABASE_URL: 'postgresql://x@db.example.com/x',
      DATABASE_DIRECT_URL: 'postgresql://x@db.example.com/x',
      DATABASE_SCHEMA_PUSH: false,
      PAYLOAD_SECRET: 'x'.repeat(40),
      SERVER_URL: 'https://sehamlatino.co',
      FRONTEND_URL: 'https://www.sehamlatino.co',
      TRUSTED_ORIGINS: [],
      DATABASE_POOL_MAX: 3,
      NOTIFICATION_WORKER_BATCH_SIZE: 10,
      NOTIFICATION_MAX_ATTEMPTS: 8,
      WHATSAPP_GIFT_TEMPLATE_INCLUDES_MESSAGE: false,
    })
    expect(domain).toBe('sehamlatino.co')
  })
})