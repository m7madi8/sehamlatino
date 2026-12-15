import type { Payload } from 'payload'

import { COURSES_COLLECTION } from '@/lib/constants'
import { ORDERS_COLLECTION } from '@/lib/constants'
import { getEffectiveEnrollmentStatus, hasLearningAccess } from '@/lib/enrollment-lifecycle'
import type { AccessPolicySnapshot } from '@/lib/access-policy-snapshot'
import { CommerceError } from '@/services/commerce-errors'
import { getStudentCourseEntitlement } from '@/services/entitlement'

const BLOCKING_ORDER_STATUSES = ['pending'] as const

export async function assertNoBlockingOwnership(
  payload: Payload,
  studentId: number,
  courseId: number,
  now = new Date(),
): Promise<void> {
  const entitlement = await getStudentCourseEntitlement(payload, studentId, courseId, now)
  if (entitlement) {
    const effective = entitlement.effectiveStatus
    if (hasLearningAccess(effective)) {
      throw new CommerceError(
        'You already have active access to this course.',
        'already_enrolled',
        409,
      )
    }
    if (effective === 'scheduled') {
      throw new CommerceError(
        'You already have a scheduled enrollment for this course.',
        'enrollment_scheduled',
        409,
      )
    }
  }

  const pendingOrders = await payload.find({
    collection: ORDERS_COLLECTION,
    where: {
      and: [
        { student: { equals: studentId } },
        { orderStatus: { in: [...BLOCKING_ORDER_STATUSES] } },
      ],
    },
    depth: 1,
    limit: 50,
    overrideAccess: true,
  })

  for (const order of pendingOrders.docs) {
    const items = (order.items ?? []) as { course?: number | { id: number } }[]
    const match = items.some((item) => {
      const cid = typeof item.course === 'object' ? item.course?.id : item.course
      return cid === courseId
    })
    if (match) {
      throw new CommerceError(
        'A pending order already exists for this course.',
        'pending_order_exists',
        409,
        { orderReference: order.orderReference },
      )
    }
  }
}

export async function loadCourseBySlug(payload: Payload, slug: string) {
  const courses = await payload.find({
    collection: COURSES_COLLECTION,
    where: { slug: { equals: slug.toLowerCase() } },
    limit: 1,
    overrideAccess: true,
  })
  const course = courses.docs[0]
  if (!course) throw new CommerceError('Course not found.', 'not_found', 404)
  return course
}

export function enrollmentRenewalWouldConflict(
  enrollment: {
    status: string
    startsAt: string
    expiresAt?: string | null
    revokedAt?: string | null
    accessPolicySnapshot?: AccessPolicySnapshot | null
  },
  now = new Date(),
): boolean {
  const status = getEffectiveEnrollmentStatus(
    {
      startsAt: enrollment.startsAt,
      expiresAt: enrollment.expiresAt,
      revokedAt: enrollment.revokedAt,
      status: enrollment.status as 'scheduled' | 'active' | 'expired' | 'revoked',
      accessPolicySnapshot: enrollment.accessPolicySnapshot ?? null,
    },
    now,
  )
  return status === 'active' || status === 'scheduled'
}