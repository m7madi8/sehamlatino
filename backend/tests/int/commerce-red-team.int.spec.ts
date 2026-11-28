// @vitest-environment node
import config from '@/payload.config'
import { POST as checkoutPOST } from '@/app/api/academy/v1/checkout/sessions/route'
import { GET as orderGET } from '@/app/api/academy/v1/me/orders/[reference]/route'
import { ORDERS_COLLECTION, PAYMENTS_COLLECTION, STUDENTS_COLLECTION } from '@/lib/constants'
import { normalizeEmail } from '@/lib/normalize-email'
import { getPayload, type Payload } from 'payload'
import { mintStudentSessionCookie } from '../helpers/student-session-cookie'

import { describe, it, beforeAll, expect } from 'vitest'

let payload: Payload

describe('Commerce red team (Phase 07)', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  it('suspended student cannot start checkout', async () => {
    const email = normalizeEmail(`susp-checkout-${Date.now()}@example.test`)
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Susp',
        lastName: 'Checkout',
        email,
        password: 'SehamTest2026!',
        accountStatus: 'suspended',
      },
      overrideAccess: true,
    })
    const cookie = await mintStudentSessionCookie(payload, { id: student.id, email })
    const res = await checkoutPOST(
      new Request('http://localhost:3000/api/academy/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          cookie,
          'Content-Type': 'application/json',
          'Idempotency-Key': `susp-${Date.now()}`,
          origin: process.env.FRONTEND_URL ?? 'http://localhost:3000',
        },
        body: JSON.stringify({ courseSlug: 'bachata-lady-style', currency: 'USD' }),
      }),
    )
    expect(res.status).toBe(401)
  })

  it('student cannot mark payments verified via Local API', async () => {
    await expect(
      payload.create({
        collection: PAYMENTS_COLLECTION,
        data: {
          order: 1,
          provider: 'fake',
          currency: 'USD',
          amountMinor: 100,
          status: 'succeeded',
          verificationStatus: 'verified',
        },
        overrideAccess: false,
        user: { id: 999_999, collection: 'students', email: 'x@test' } as never,
      }),
    ).rejects.toThrow()
  })

  it('orders collection disables GraphQL mutations', async () => {
    const cfg = await config
    const orders = cfg.collections?.find((c) => typeof c === 'object' && c.slug === 'orders')
    expect(orders && typeof orders === 'object' && !Array.isArray(orders)).toBeTruthy()
    if (orders && typeof orders === 'object' && !Array.isArray(orders)) {
      const graphQL = orders.graphQL
      expect(graphQL && typeof graphQL === 'object' && graphQL.disableMutations).toBe(true)
    }
  })

  it('unknown order reference returns 404 for authenticated student', async () => {
    const email = normalizeEmail(`orphan-ref-${Date.now()}@example.test`)
    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Ref',
        lastName: 'Probe',
        email,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const cookie = await mintStudentSessionCookie(payload, { id: student.id, email })
    const res = await orderGET(
      new Request('http://localhost:3000/api/academy/v1/me/orders/SEA-19990101-FAKE', {
        headers: { cookie },
      }),
      { params: Promise.resolve({ reference: 'SEA-19990101-FAKE' }) },
    )
    expect(res.status).toBe(404)
  })
})