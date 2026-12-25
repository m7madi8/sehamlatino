// @vitest-environment node
import config from '@/payload.config'
import { REGISTRATION_REQUESTS_COLLECTION, SERVICE_OFFERINGS_COLLECTION } from '@/lib/constants'
import { normalizeEmail } from '@/lib/normalize-email'
import { getPayload, type Payload } from 'payload'
import {
  deleteRegistrationRequest,
  rejectRegistrationRequest,
  submitRegistrationRequest,
  transitionRegistrationRequest,
} from '@/services/registration-requests'
import { beforeAll, describe, expect, it } from 'vitest'

let payload: Payload
let staffUserId: number
const offeringSlug = `reg-del-${Date.now()}`

beforeAll(async () => {
  payload = await getPayload({ config })
  const staff = await payload.find({ collection: 'users', limit: 1, overrideAccess: true })
  staffUserId = staff.docs[0]?.id ?? 1

  await payload.create({
    collection: SERVICE_OFFERINGS_COLLECTION,
    data: {
      slug: offeringSlug,
      kind: 'self_development',
      status: 'published',
      title: 'Delete flow offering',
      audienceEligibility: 'all',
      pricingMode: 'quote_required',
      sortOrder: 1,
    },
    locale: 'ar',
    overrideAccess: true,
  })
})

async function submitPending() {
  const email = normalizeEmail(`reg-del-${Date.now()}-${Math.random()}@example.test`)
  const { requestReference } = await submitRegistrationRequest(payload, {
    serviceKind: 'studio_offering',
    serviceSlug: offeringSlug,
    fullName: 'Delete Test',
    email,
    whatsappCountryCode: '+972',
    whatsappNationalNumber: '501234567',
    location: 'Ramla',
    gender: 'female',
    preferredLocale: 'ar',
  })
  const found = await payload.find({
    collection: REGISTRATION_REQUESTS_COLLECTION,
    where: { requestReference: { equals: requestReference } },
    limit: 1,
    overrideAccess: true,
  })
  const id = found.docs[0]?.id
  if (!id) throw new Error('request not created')
  return id
}

describe('registration request delete (staff)', () => {
  it('deletes a new pending request', async () => {
    const id = await submitPending()
    await deleteRegistrationRequest(payload, id, staffUserId)
    await expect(
      payload.findByID({ collection: REGISTRATION_REQUESTS_COLLECTION, id, overrideAccess: true }),
    ).rejects.toThrow()
  })

  it('blocks delete after rejection via service', async () => {
    const id = await submitPending()
    await rejectRegistrationRequest(payload, id, staffUserId, {})
    await expect(deleteRegistrationRequest(payload, id, staffUserId)).rejects.toThrow(/awaiting review/i)
    const still = await payload.findByID({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      id,
      overrideAccess: true,
    })
    expect(still.id).toBe(id)
  })

  it('blocks delete after acceptance via service', async () => {
    const id = await submitPending()
    await transitionRegistrationRequest(payload, id, staffUserId, 'under_review')
    await transitionRegistrationRequest(payload, id, staffUserId, 'accepted')
    await expect(deleteRegistrationRequest(payload, id, staffUserId)).rejects.toThrow(/awaiting review/i)
  })

  it('blocks direct payload.delete on rejected request (hook)', async () => {
    const id = await submitPending()
    await rejectRegistrationRequest(payload, id, staffUserId, {})
    await expect(
      payload.delete({ collection: REGISTRATION_REQUESTS_COLLECTION, id, overrideAccess: true }),
    ).rejects.toThrow()
  })
})