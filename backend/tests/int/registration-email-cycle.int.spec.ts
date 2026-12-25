// @vitest-environment node
import config from '@/payload.config'
import {
  NOTIFICATION_OUTBOX_COLLECTION,
  REGISTRATION_REQUESTS_COLLECTION,
  SERVICE_OFFERINGS_COLLECTION,
} from '@/lib/constants'
import { normalizeEmail } from '@/lib/normalize-email'
import { registrationNotificationEventReference } from '@/services/registration-notifications'
import {
  approveRegistrationRequest,
  submitRegistrationRequest,
  transitionRegistrationRequest,
} from '@/services/registration-requests'
import * as checkoutHosted from '@/services/checkout-hosted-payment'
import { getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it, vi } from 'vitest'

let payload: Payload
let staffUserId: number
const offeringSlug = `reg-email-${Date.now()}`

describe('registration email cycle', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const staff = await payload.find({
      collection: 'users',
      limit: 1,
      overrideAccess: true,
    })
    staffUserId = staff.docs[0]!.id
    await payload.create({
      collection: SERVICE_OFFERINGS_COLLECTION,
      data: {
        slug: offeringSlug,
        kind: 'self_development',
        status: 'published',
        title: 'Email cycle test offering',
        audienceEligibility: 'all',
        pricingMode: 'quote_required',
        sortOrder: 1,
      },
      locale: 'ar',
      overrideAccess: true,
    })
  })

  it('submit enqueues a single received email; idempotent replay does not duplicate', async () => {
    const email = normalizeEmail(`rcvd-${Date.now()}@example.test`)
    const idem = `idem-${Date.now()}`
    const submitted = await submitRegistrationRequest(payload, {
      serviceKind: 'studio_offering',
      serviceSlug: offeringSlug,
      fullName: 'Received Once',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234567',
      location: 'Haifa',
      gender: 'female',
      preferredLocale: 'ar',
      idempotencyKey: idem,
    })
    await submitRegistrationRequest(payload, {
      serviceKind: 'studio_offering',
      serviceSlug: offeringSlug,
      fullName: 'Received Once',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234567',
      location: 'Haifa',
      gender: 'female',
      preferredLocale: 'ar',
      idempotencyKey: idem,
    })

    const outbox = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: { notificationType: { equals: 'registration_request_received' } },
      limit: 200,
      overrideAccess: true,
    })
    const rows = outbox.docs.filter((r) => {
      const p = r.payloadSummary as { requestReference?: string } | null
      return p?.requestReference === submitted.requestReference
    })
    expect(rows).toHaveLength(1)
    expect(rows[0]?.eventReference).toBe(
      registrationNotificationEventReference('received', submitted.requestReference, 'initial'),
    )
    const rendered = rows[0]?.payloadSummary as { paymentUrl?: string } | null
    expect(rendered?.paymentUrl).toBeUndefined()
  })

  it('approve enqueues one approval email; second approve attempt does not enqueue another', async () => {
    vi.spyOn(checkoutHosted, 'attachHostedCheckoutToOrder').mockResolvedValue({
      checkoutUrl: 'https://pay.hyp.co.il/p/?Order=MOCK-DUP',
      paymentId: 1,
    } as Awaited<ReturnType<typeof checkoutHosted.attachHostedCheckoutToOrder>>)

    const email = normalizeEmail(`appr-dup-${Date.now()}@example.test`)
    const submitted = await submitRegistrationRequest(payload, {
      serviceKind: 'studio_offering',
      serviceSlug: offeringSlug,
      fullName: 'Approve Dup',
      email,
      whatsappCountryCode: '+972',
      whatsappNationalNumber: '501234567',
      location: 'Haifa',
      gender: 'female',
      preferredLocale: 'ar',
    })
    const row = await payload.find({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      where: { requestReference: { equals: submitted.requestReference } },
      limit: 1,
      overrideAccess: true,
    })
    const requestId = row.docs[0]!.id
    await transitionRegistrationRequest(payload, requestId, staffUserId, 'under_review')
    await approveRegistrationRequest(payload, requestId, staffUserId, {
      finalPriceIls: 180,
      currency: 'ILS',
      locale: 'ar',
    })

    await expect(
      approveRegistrationRequest(payload, requestId, staffUserId, {
        finalPriceIls: 180,
        currency: 'ILS',
        locale: 'ar',
      }),
    ).rejects.toThrow()

    const outbox = await payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: { notificationType: { equals: 'registration_payment_link' } },
      limit: 200,
      overrideAccess: true,
    })
    const paymentEmails = outbox.docs.filter((r) => {
      const p = r.payloadSummary as { requestReference?: string } | null
      return p?.requestReference === submitted.requestReference
    })
    expect(paymentEmails).toHaveLength(1)
    expect(paymentEmails[0]?.eventReference).toBe(
      registrationNotificationEventReference('payment_link', submitted.requestReference, 'initial'),
    )
    const summary = paymentEmails[0]?.payloadSummary as {
      paymentUrl?: string
      subtotalMinor?: number
    } | null
    expect(summary?.paymentUrl).toMatch(/^https:\/\/www\.sehamlatino\.co\/pay\/[a-f0-9]{64}$/)
  })
})
