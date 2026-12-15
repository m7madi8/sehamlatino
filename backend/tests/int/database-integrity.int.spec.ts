// @vitest-environment node
/**
 * Requires isolated local disposable DB from test.env (never Neon).
 * Prefer: docker compose up -d postgres && npx tsx scripts/ops/provision-test-db.mts && migrate
 */
import config from '@/payload.config'
import { COURSES_COLLECTION, ENROLLMENTS_COLLECTION, ORDERS_COLLECTION, STUDENTS_COLLECTION } from '@/lib/constants'
import { createCheckoutOrder } from '@/services/checkout'
import { getPayload, type Payload } from 'payload'
import { describe, it, beforeAll, expect } from 'vitest'
import pg from 'pg'

let payload: Payload
let staffUser: { id: number; collection: 'users'; role: 'owner' }
let dbAvailable = false

async function assertLocalTestDb(): Promise<void> {
  const url = process.env.DATABASE_URL ?? ''
  expect(url).toMatch(/127\.0\.0\.1|localhost/)
  expect(url).toMatch(/test/i)
  expect(url.toLowerCase()).not.toContain('neon.tech')

  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    const v = await client.query('SELECT current_database() AS db')
    expect(String(v.rows[0].db)).toMatch(/test/i)
  } finally {
    await client.end()
  }
}

async function createCourse(slugSuffix: string) {
  const created = await payload.create({
    collection: COURSES_COLLECTION,
    data: {
      slug: `integrity-${slugSuffix}-${Date.now()}`,
      title: `Integrity ${slugSuffix}`,
      status: 'published',
      visibility: 'public',
      purchasable: false,
      pricing: [{ currency: 'USD', amountMinor: 5000, enabled: true, acceptedForPayment: false }],
      accessDuration: { kind: 'calendar_months', value: 6 },
    },
    locale: 'en',
    overrideAccess: true,
    user: staffUser,
  })
  return created
}

describe('Database integrity remediation', () => {
  beforeAll(async () => {
    try {
      await assertLocalTestDb()
      payload = await getPayload({ config: await config })
      const admin = await payload.create({
        collection: 'users',
        data: {
          email: `integrity-owner-${Date.now()}@test.seham`,
          password: 'SehamAdminTest2026!',
          role: 'owner',
        },
        overrideAccess: true,
      })
      staffUser = { id: admin.id, collection: 'users', role: 'owner' }
      dbAvailable = true
    } catch (err) {
      console.warn(
        '[database-integrity] Skipping DB-backed cases — disposable local Postgres unavailable:',
        err instanceof Error ? err.message : err,
      )
      dbAvailable = false
    }
  }, 120_000)

  it('rejects duplicate live enrollments for the same student+course', async (ctx) => {
    if (!dbAvailable) ctx.skip()

    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Dup',
        lastName: 'Enroll',
        email: `dup-enroll-${Date.now()}@example.test`,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })

    const course = await createCourse('dup')
    const courseId = course.id

    await payload.create({
      collection: ENROLLMENTS_COLLECTION,
      data: {
        student: student.id,
        course: courseId,
        source: 'manual',
        startsAt: new Date().toISOString(),
        status: 'active',
      },
      overrideAccess: true,
      user: staffUser,
    })

    await expect(
      payload.create({
        collection: ENROLLMENTS_COLLECTION,
        data: {
          student: student.id,
          course: courseId,
          source: 'manual',
          startsAt: new Date().toISOString(),
          status: 'active',
        },
        overrideAccess: true,
        user: staffUser,
      }),
    ).rejects.toThrow(/already has a scheduled or active enrollment|unique|duplicate/i)
  })

  it('allows re-enrollment after revoke (historical row preserved)', async (ctx) => {
    if (!dbAvailable) ctx.skip()

    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Re',
        lastName: 'Enroll',
        email: `re-enroll-${Date.now()}@example.test`,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })

    const courseId = (await createCourse('renew')).id

    const first = await payload.create({
      collection: ENROLLMENTS_COLLECTION,
      data: {
        student: student.id,
        course: courseId,
        source: 'manual',
        startsAt: new Date().toISOString(),
        status: 'active',
      },
      overrideAccess: true,
      user: staffUser,
    })

    await payload.update({
      collection: ENROLLMENTS_COLLECTION,
      id: first.id,
      data: { status: 'revoked', revocationReason: 'test' },
      overrideAccess: true,
      user: staffUser,
    })

    const second = await payload.create({
      collection: ENROLLMENTS_COLLECTION,
      data: {
        student: student.id,
        course: courseId,
        source: 'manual',
        startsAt: new Date().toISOString(),
        status: 'active',
      },
      overrideAccess: true,
      user: staffUser,
    })
    expect(second.id).not.toBe(first.id)

    const all = await payload.find({
      collection: ENROLLMENTS_COLLECTION,
      where: {
        and: [{ student: { equals: student.id } }, { course: { equals: courseId } }],
      },
      overrideAccess: true,
    })
    expect(all.totalDocs).toBe(2)
  })

  it('handles concurrent enrollment grants with a single live winner', async (ctx) => {
    if (!dbAvailable) ctx.skip()

    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Conc',
        lastName: 'Enroll',
        email: `conc-enroll-${Date.now()}@example.test`,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })

    const courseId = (await createCourse('race')).id

    const attempts = await Promise.allSettled(
      Array.from({ length: 8 }, () =>
        payload.create({
          collection: ENROLLMENTS_COLLECTION,
          data: {
            student: student.id,
            course: courseId,
            source: 'manual',
            startsAt: new Date().toISOString(),
            status: 'active',
          },
          overrideAccess: true,
          user: staffUser,
        }),
      ),
    )

    const ok = attempts.filter((a) => a.status === 'fulfilled').length
    const failed = attempts.filter((a) => a.status === 'rejected').length
    expect(ok).toBe(1)
    expect(failed).toBe(7)

    const live = await payload.find({
      collection: ENROLLMENTS_COLLECTION,
      where: {
        and: [
          { student: { equals: student.id } },
          { course: { equals: courseId } },
          { status: { in: ['scheduled', 'active'] } },
        ],
      },
      overrideAccess: true,
    })
    expect(live.totalDocs).toBe(1)
  })

  it('creates checkout order + idempotency atomically and replays concurrent keys', async (ctx) => {
    if (!dbAvailable) ctx.skip()

    const created = await payload.create({
      collection: COURSES_COLLECTION,
      data: {
        slug: `integrity-checkout-${Date.now()}`,
        title: 'Integrity checkout course',
        status: 'published',
        visibility: 'public',
        purchasable: true,
        pricing: [{ currency: 'USD', amountMinor: 9900, enabled: true, acceptedForPayment: true }],
        accessDuration: { kind: 'calendar_months', value: 12 },
      },
      locale: 'en',
      overrideAccess: true,
      user: staffUser,
    })
    const course = await payload.update({
      collection: COURSES_COLLECTION,
      id: created.id,
      data: { commercialReady: true, purchasable: true, title: 'Integrity checkout course' },
      locale: 'en',
      overrideAccess: true,
      user: staffUser,
      context: { preserveCommercialReady: true },
    })

    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Checkout',
        lastName: 'Atomic',
        email: `checkout-atomic-${Date.now()}@example.test`,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })

    const idempotencyKey = `idem-${Date.now()}`
    const results = await Promise.all(
      Array.from({ length: 6 }, () =>
        createCheckoutOrder(payload, student as never, {
          courseSlug: course.slug,
          currency: 'USD',
          idempotencyKey,
        }),
      ),
    )

    const refs = new Set(results.map((r) => r.orderReference))
    expect(refs.size).toBe(1)
    expect(results.every((r) => r.totalMinor === 9900)).toBe(true)

    const orders = await payload.find({
      collection: ORDERS_COLLECTION,
      where: { student: { equals: student.id } },
      overrideAccess: true,
    })
    expect(orders.totalDocs).toBe(1)
  })

  it('rejects fractional monetary values at the database and rolls back the TX', async (ctx) => {
    if (!dbAvailable) ctx.skip()

    const student = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Money',
        lastName: 'Check',
        email: `money-check-${Date.now()}@example.test`,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })

    const url = process.env.DATABASE_URL!
    const client = new pg.Client({ connectionString: url })
    await client.connect()
    try {
      const constraints = await client.query(
        `SELECT 1 FROM pg_constraint WHERE conname = 'orders_total_minor_integer_nonneg'`,
      )
      expect(constraints.rowCount).toBeGreaterThan(0)

      await client.query('BEGIN')
      await expect(
        client.query(
          `INSERT INTO orders (
            order_reference, student_id, order_status, payment_status, fulfillment_status,
            currency, subtotal_minor, discount_minor, tax_minor, total_minor, updated_at, created_at
          ) VALUES (
            $1, $2,
            'pending', 'unpaid', 'unfulfilled', 'USD',
            10.5, 0, 0, 10.5, now(), now()
          )`,
          [`SEA-FRAC-${Date.now()}`, student.id],
        ),
      ).rejects.toThrow(/integer_nonneg|check constraint|violates/i)
      await client.query('ROLLBACK')

      const leftover = await client.query(
        `SELECT COUNT(*)::int AS n FROM orders WHERE order_reference LIKE 'SEA-FRAC-%'`,
      )
      expect(leftover.rows[0].n).toBe(0)
    } finally {
      await client.end()
    }
  })

  it('keeps student enrollment reads scoped to the authenticated student', async (ctx) => {
    if (!dbAvailable) ctx.skip()

    const a = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Iso',
        lastName: 'A',
        email: `iso-a-${Date.now()}@example.test`,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })
    const b = await payload.create({
      collection: STUDENTS_COLLECTION,
      data: {
        firstName: 'Iso',
        lastName: 'B',
        email: `iso-b-${Date.now()}@example.test`,
        password: 'SehamTest2026!',
        accountStatus: 'active',
      },
      overrideAccess: true,
    })

    const course = await createCourse('iso')

    await payload.create({
      collection: ENROLLMENTS_COLLECTION,
      data: {
        student: a.id,
        course: course.id,
        source: 'manual',
        startsAt: new Date().toISOString(),
        status: 'active',
      },
      overrideAccess: true,
      user: staffUser,
    })

    const scoped = await payload.find({
      collection: ENROLLMENTS_COLLECTION,
      overrideAccess: false,
      // Student access helper requires accountStatus on the user object.
      user: { ...b, collection: 'students' } as never,
      limit: 50,
    })
    expect(scoped.docs.every((d) => {
      const sid = typeof d.student === 'object' ? d.student?.id : d.student
      return sid === b.id
    })).toBe(true)
    expect(scoped.totalDocs).toBe(0)

    const own = await payload.find({
      collection: ENROLLMENTS_COLLECTION,
      overrideAccess: false,
      user: { ...a, collection: 'students' } as never,
      limit: 50,
    })
    expect(own.totalDocs).toBe(1)
    expect(
      own.docs.every((d) => {
        const sid = typeof d.student === 'object' ? d.student?.id : d.student
        return sid === a.id
      }),
    ).toBe(true)
  })
})
