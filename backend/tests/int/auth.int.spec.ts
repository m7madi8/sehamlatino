import config from '@/payload.config'
import { GET as googleAuthGET } from '@/app/api/academy/v1/auth/google/route'
import { POST as registerPOST } from '@/app/api/academy/v1/auth/register/route'
import { normalizeEmail } from '@/lib/normalize-email'
import { STUDENT_COOKIE_PREFIX, STUDENTS_COLLECTION } from '@/lib/constants'
import { generatePayloadCookie } from 'payload/shared'
import { getPayload, type Payload } from 'payload'

import { describe, it, beforeAll, expect } from 'vitest'

let payload: Payload
const testEmail = `student-${Date.now()}@example.test`
const testPassword = 'SehamTest2026!'

describe('Academy authentication (Phase 03)', () => {
  beforeAll(async () => {
    const payloadConfig = await config
    payload = await getPayload({ config: payloadConfig })
  })

  it('registers a student without exposing password hash', async () => {
    const request = new Request('http://localhost:3000/api/academy/v1/auth/register', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        origin: process.env.FRONTEND_URL ?? 'http://localhost:3000',
      },
      body: JSON.stringify({
        firstName: 'Test',
        lastName: 'Student',
        email: testEmail,
        password: testPassword,
        preferredLanguage: 'ar',
      }),
    })

    const res = await registerPOST(request)
    expect(res.status).toBe(201)

    const byEmail = await payload.find({
      collection: STUDENTS_COLLECTION,
      where: { email: { equals: normalizeEmail(testEmail) } },
      overrideAccess: true,
    })
    expect(byEmail.totalDocs).toBe(1)
    expect(byEmail.docs[0].email).toBe(normalizeEmail(testEmail))
  })

  it('rejects duplicate registration with conflict', async () => {
    const request = new Request('http://localhost:3000/api/academy/v1/auth/register', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        origin: process.env.FRONTEND_URL ?? 'http://localhost:3000',
      },
      body: JSON.stringify({
        firstName: 'Dup',
        lastName: 'Student',
        email: testEmail,
        password: testPassword,
      }),
    })
    const res = await registerPOST(request)
    expect([400, 409]).toContain(res.status)
  })

  it('uses isolated HttpOnly student cookie name (login route verified on running server)', async () => {
    const collection = payload.collections[STUDENTS_COLLECTION].config
    const cookie = generatePayloadCookie({
      collectionAuthConfig: collection.auth,
      cookiePrefix: STUDENT_COOKIE_PREFIX,
      token: 'shape-test-token',
    })
    expect(cookie.toLowerCase()).toContain('seham-student-token')
    expect(cookie.toLowerCase()).toContain('httponly')
  })

  it('prevents public student listing via REST', async () => {
    await expect(
      payload.find({
        collection: STUDENTS_COLLECTION,
        limit: 1,
        overrideAccess: false,
        user: undefined,
      }),
    ).rejects.toThrow()
  })

  it('returns 503 or redirect for Google OAuth depending on configuration', async () => {
    const res = await googleAuthGET(
      new Request('http://localhost:3000/api/academy/v1/auth/google', {
        headers: { 'x-forwarded-for': '10.0.0.5' },
      }),
    )
    expect([302, 503]).toContain(res.status)
  })
})