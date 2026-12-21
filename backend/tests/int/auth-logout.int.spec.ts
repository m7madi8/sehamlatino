// @vitest-environment node
import config from '@/payload.config'
import { GET as meGET } from '@/app/api/academy/v1/auth/me/route'
import { POST as loginPOST } from '@/app/api/academy/v1/auth/login/route'
import { POST as logoutPOST } from '@/app/api/academy/v1/auth/logout/route'
import { logoutStudentClearCookies } from '@/lib/academy-auth'
import { normalizeEmail } from '@/lib/normalize-email'
import { STUDENTS_COLLECTION } from '@/lib/constants'
import { getPayload, type Payload } from 'payload'

import { describe, it, beforeAll, expect } from 'vitest'

let payload: Payload
const frontendOrigin = () => (process.env.FRONTEND_URL ?? 'http://localhost:3000').replace(/\/$/, '')

function setCookieValues(res: Response): string[] {
  if (typeof res.headers.getSetCookie === 'function') {
    return res.headers.getSetCookie()
  }
  const single = res.headers.get('set-cookie')
  return single ? [single] : []
}

describe('POST /api/academy/v1/auth/logout', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  it('after logout, GET /auth/me returns 401 for the same browser cookie jar', async () => {
    const email = normalizeEmail(`logout-flow-${Date.now()}@example.test`)
    await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Logout',
        lastName: 'Flow',
        email,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })

    const loginRes = await loginPOST(
      new Request('http://localhost:3000/api/academy/v1/auth/login', {
        method: 'POST',
        headers: {
          origin: frontendOrigin(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password: 'SehamTest2026!' }),
      }),
    )
    expect(loginRes.status).toBe(200)
    const loginCookies = setCookieValues(loginRes).join('; ')
    expect(loginCookies).toContain('seham-student-token=')

    const logoutRes = await logoutPOST(
      new Request('http://localhost:3000/api/academy/v1/auth/logout', {
        method: 'POST',
        headers: {
          origin: frontendOrigin(),
          cookie: loginCookies,
        },
        body: '{}',
      }),
    )
    expect(logoutRes.status).toBe(200)
    const cleared = setCookieValues(logoutRes)
    expect(cleared.some((c) => c.toLowerCase().includes('seham-student-token='))).toBe(true)

    const cookiePairs = cleared.map((line) => line.split(';')[0]?.trim()).filter(Boolean)
    const meRes = await meGET(
      new Request('http://localhost:3000/api/academy/v1/auth/me', {
        headers: { cookie: cookiePairs.join('; ') },
      }),
    )
    expect(meRes.status).toBe(401)
  })

  it('rejects disallowed Origin without clearing session cookies', async () => {
    const res = await logoutPOST(
      new Request('http://localhost:3000/api/academy/v1/auth/logout', {
        method: 'POST',
        headers: {
          origin: 'https://evil.example',
          cookie: 'seham-student-token=still-valid-looking',
        },
        body: '{}',
      }),
    )
    expect(res.status).toBe(403)
    const body = (await res.json()) as { code?: string }
    expect(body.code).toBe('cors_forbidden')
    expect(setCookieValues(res)).toHaveLength(0)
  })

  it('clears cookies even when no active student session is present', async () => {
    const res = await logoutPOST(
      new Request('http://localhost:3000/api/academy/v1/auth/logout', {
        method: 'POST',
        headers: {
          origin: frontendOrigin(),
        },
        body: '{}',
      }),
    )
    expect(res.status).toBe(200)
    const cleared = setCookieValues(res)
    expect(cleared.length).toBeGreaterThan(0)
    expect(cleared.some((c) => c.toLowerCase().includes('seham-student-token='))).toBe(true)
  })

  it('issues host-only and domain clears when student cookies use a shared domain', () => {
    const cookies = logoutStudentClearCookies(payload)
    expect(cookies.length).toBeGreaterThanOrEqual(1)
    const lower = cookies.map((c) => c.toLowerCase())
    const withDomain = lower.filter((c) => c.includes('domain='))
    const hostOnly = lower.filter((c) => !c.includes('domain='))
    if (withDomain.length > 0) {
      expect(hostOnly.length).toBeGreaterThanOrEqual(1)
    }
    for (const cookie of cookies) {
      expect(cookie.toLowerCase()).toMatch(/expires=|max-age=0/)
    }
  })
})