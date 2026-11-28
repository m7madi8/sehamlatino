// @vitest-environment node
/**
 * Real JWT signing works in Node (jose breaks under Vitest/jsdom during payload.login).
 * These tests exercise route handlers with cryptographically valid student cookies.
 */
import config from '@/payload.config'
import { POST as loginPOST } from '@/app/api/academy/v1/auth/login/route'
import { GET as libraryGET } from '@/app/api/academy/v1/me/library/route'
import { STUDENTS_COLLECTION } from '@/lib/constants'
import { normalizeEmail } from '@/lib/normalize-email'
import { getPayload, type Payload } from 'payload'
import { mintStudentSessionCookie } from '../helpers/student-session-cookie'

import { describe, it, beforeAll, expect } from 'vitest'

let payload: Payload

describe('HTTP student session (node env)', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  it('payload.login() signs tokens in node test environment', async () => {
    const email = normalizeEmail(`node-login-${Date.now()}@example.test`)
    const password = 'SehamTest2026!'
    await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Node',
        lastName: 'Login',
        email,
        password,
        accountStatus: 'active',
      },
      overrideAccess: true,
    })

    const result = await payload.login({
      collection: STUDENTS_COLLECTION,
      data: { email, password },
    })
    expect(result.token).toBeTruthy()
  })

  it('login route returns seham-student-token cookie on successful auth', async () => {
    const email = normalizeEmail(`route-login-${Date.now()}@example.test`)
    const password = 'SehamTest2026!'
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Route',
        lastName: 'Login',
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
    expect(res.headers.get('set-cookie') ?? '').toContain('seham-student-token')

    const cookie = await mintStudentSessionCookie(payload, { id: student.id, email })
    const lib = await libraryGET(
      new Request('http://localhost:3000/api/academy/v1/me/library', { headers: { cookie } }),
    )
    expect(lib.status).toBe(200)
  })
})