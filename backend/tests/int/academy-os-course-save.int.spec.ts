// @vitest-environment node
import config from '@/payload.config'
import { saveCourse } from '@/academy-os/actions/courses'
import { COURSES_COLLECTION } from '@/lib/constants'
import { getPayload, type Payload } from 'payload'
import { describe, it, beforeAll, expect, vi } from 'vitest'

vi.mock('@/academy-os/auth/session', () => ({
  requireAdminSession: vi.fn(),
}))

import { requireAdminSession } from '@/academy-os/auth/session'

let payload: Payload
let staff: { id: number; email: string; role: 'owner'; collection: 'users' }

describe('Academy OS course save', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const admin = await payload.create({
      collection: 'users',
      data: {
        email: `aos-save-${Date.now()}@test.seham`,
        password: 'SehamAdminTest2026!',
        role: 'owner',
      },
      overrideAccess: true,
    })
    staff = { id: admin.id, email: admin.email, role: 'owner', collection: 'users' }
    vi.mocked(requireAdminSession).mockResolvedValue({
      payload,
      user: admin,
      locale: 'ar',
    })
  })

  it('creates course through saveCourse action', async () => {
    const slug = `aos-int-${Date.now()}`
    const result = await saveCourse(null, {
      slug,
      level: 'beginner',
      courseType: 'online_program',
      sortOrder: 500,
      featured: false,
      pricing: [{ currency: 'ILS', amountMinor: 9900, enabled: true }],
      accessDuration: { kind: 'calendar_months', value: 12 },
      status: 'draft',
      visibility: 'private',
      purchasable: false,
      audienceEligibility: 'all',
      registrationPricingMode: 'fixed',
      contentAr: { title: `كورس ${slug}` },
      contentEn: { title: `Course ${slug}` },
    })

    expect(result.id).toBeGreaterThan(0)
    const row = await payload.find({
      collection: COURSES_COLLECTION,
      where: { slug: { equals: slug } },
      overrideAccess: true,
    })
    expect(row.docs[0]?.purchasable).toBe(false)
    void staff
  })
})