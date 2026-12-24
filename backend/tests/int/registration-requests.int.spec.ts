// @vitest-environment node
import config from '@/payload.config'
import { POST as registrationPOST } from '@/server/academy-v1/routes/registration-requests'
import {
  COURSES_COLLECTION,
  REGISTRATION_REQUESTS_COLLECTION,
  SERVICE_OFFERINGS_COLLECTION,
} from '@/lib/constants'
import { normalizeEmail } from '@/lib/normalize-email'
import { getPayload, type Payload } from 'payload'

import { beforeAll, describe, expect, it } from 'vitest'

let payload: Payload
const courseSlug = `reg-course-${Date.now()}`
const offeringSlug = `reg-studio-${Date.now()}`

function uniqueIp(): string {
  return `reg-test-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function postRegistration(body: Record<string, unknown>, extraHeaders: Record<string, string> = {}) {
  return registrationPOST(
    new Request('http://localhost/api/academy/v1/registration-requests', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: process.env.FRONTEND_URL ?? 'http://localhost:3000',
        'X-Forwarded-For': uniqueIp(),
        ...extraHeaders,
      },
      body: JSON.stringify(body),
    }),
  )
}

beforeAll(async () => {
  payload = await getPayload({ config })

  await payload.create({
    collection: COURSES_COLLECTION,
    data: {
      slug: courseSlug,
      title: 'Registration test course',
      status: 'published',
      visibility: 'public',
      purchasable: true,
      audienceEligibility: 'female_only',
      registrationPricingMode: 'fixed',
      level: 'beginner',
      courseType: 'online_program',
      pricing: [{ currency: 'ILS', amountMinor: 100_00, enabled: true, acceptedForPayment: true }],
      accessDuration: { kind: 'lifetime' },
    },
    locale: 'ar',
    overrideAccess: true,
  })

  await payload.create({
    collection: SERVICE_OFFERINGS_COLLECTION,
    data: {
      slug: offeringSlug,
      kind: 'self_development',
      status: 'published',
      title: 'Self dev test',
      audienceEligibility: 'all',
      pricingMode: 'quote_required',
      sortOrder: 50,
    },
    locale: 'ar',
    overrideAccess: true,
  })
})

describe('registration requests API', () => {
  it('accepts a studio offering submission', async () => {
    const email = normalizeEmail(`reg-${Date.now()}@example.test`)
    const res = await postRegistration({
      serviceKind: 'studio_offering',
      serviceSlug: offeringSlug,
      fullName: 'Test User',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234567',
      location: 'Haifa',
      gender: 'female',
    })
    expect(res.status).toBe(201)
    const json = await res.json()
    expect(json.requestReference).toBeTruthy()
    expect(json.status).toBe('new')
  })

  it('accepts a submission without location or gender', async () => {
    const email = normalizeEmail(`reg-contact-${Date.now()}@example.test`)
    const res = await postRegistration({
      serviceKind: 'online_course',
      serviceSlug: courseSlug,
      fullName: 'Test User',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234567',
    })
    expect(res.status).toBe(201)
    const json = await res.json()
    expect(json.requestReference).toBeTruthy()

    const rows = await payload.find({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      where: { email: { equals: email } },
      overrideAccess: true,
    })
    expect(rows.docs[0]?.location).toBe('—')
    expect(rows.docs[0]?.gender).toBe('prefer_not_say')
  })

  it('blocks gender mismatch for female-only courses', async () => {
    const email = normalizeEmail(`reg-male-${Date.now()}@example.test`)
    const res = await postRegistration({
      serviceKind: 'online_course',
      serviceSlug: courseSlug,
      fullName: 'Test User',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234567',
      location: 'Haifa',
      gender: 'male',
    })
    expect(res.status).toBe(403)
  })

  it('dedupes via Idempotency-Key', async () => {
    const email = normalizeEmail(`reg-idem-${Date.now()}@example.test`)
    const key = `idem-${Date.now()}`
    const body = {
      serviceKind: 'studio_offering',
      serviceSlug: offeringSlug,
      fullName: 'Test User',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234567',
      location: 'Haifa',
      gender: 'female',
    }
    const first = await postRegistration(body, { 'Idempotency-Key': key })
    const second = await postRegistration(body, { 'Idempotency-Key': key })
    expect(first.status).toBe(201)
    expect(second.status).toBe(201)
    const a = await first.json()
    const b = await second.json()
    expect(a.requestReference).toBe(b.requestReference)

    const rows = await payload.find({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      where: { email: { equals: email } },
      overrideAccess: true,
    })
    expect(rows.totalDocs).toBe(1)
  })
})