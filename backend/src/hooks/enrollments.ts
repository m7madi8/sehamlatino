import type { CollectionBeforeChangeHook } from 'payload'

import { isPrivilegedStaff } from '@/auth/access-helpers'
import { resolveCourseAccessPolicyForGrant } from '@/lib/bachata-course-access'
import type { AccessDurationPolicy } from '@/lib/catalog-access-duration'
import { snapshotAccessPolicy } from '@/lib/access-policy-snapshot'
import { computeExpiresAtUTC } from '@/lib/access-policy-snapshot'
import { COURSES_COLLECTION, ENROLLMENTS_COLLECTION } from '@/lib/constants'
import { recordSecurityAudit } from '@/services/audit-log'
import { assertEnrollmentSlotAvailable } from '@/services/enrollment-integrity'

const OPERATIONAL_SOURCES = new Set(['manual', 'gift'])

export const protectEnrollmentFields: CollectionBeforeChangeHook = ({ data, req, operation }) => {
  if (!data) return data
  if (operation === 'create') {
    const giftRedemption = req.context?.giftRedemption === true
    if (!giftRedemption && !isPrivilegedStaff(req)) {
      throw new Error('Only administrators may create enrollments.')
    }
    if (giftRedemption && data.source !== 'gift') {
      throw new Error('Gift redemption may only create gift-sourced enrollments.')
    }
    if (!OPERATIONAL_SOURCES.has(String(data.source))) {
      throw new Error('Only manual enrollment grants are enabled in this phase.')
    }
    data.grantedAt = new Date().toISOString()
    if (req.user) data.grantedBy = req.user.id
  }
  if (operation === 'update' && data.source && !OPERATIONAL_SOURCES.has(String(data.source))) {
    throw new Error('Reserved enrollment sources cannot be modified yet.')
  }
  return data
}

export const validateEnrollmentChange: CollectionBeforeChangeHook = async ({
  data,
  originalDoc,
  operation,
  req,
}) => {
  if (!data || !req?.payload) return data

  const studentId = typeof data.student === 'object' ? data.student?.id : data.student
  const courseId = typeof data.course === 'object' ? data.course?.id : data.course
  if (!studentId || !courseId) throw new Error('Student and course are required.')

  const student = await req.payload.findByID({
    collection: 'students',
    id: studentId,
    depth: 0,
    overrideAccess: true,
    req,
  })
  if (!student) throw new Error('Invalid student reference.')

  const course = await req.payload.findByID({
    collection: COURSES_COLLECTION,
    id: courseId,
    depth: 0,
    overrideAccess: true,
    req,
  })
  if (!course) throw new Error('Invalid course reference.')

  if (operation === 'create') {
    // Expire stale live rows + advisory lock, then refuse if a live slot remains.
    // Partial unique index enrollments_live_student_course_uidx is the concurrency backstop.
    await assertEnrollmentSlotAvailable(req.payload, Number(studentId), Number(courseId))

    const policy = resolveCourseAccessPolicyForGrant(
      course.slug,
      (course.accessDuration ?? { kind: 'calendar_months', value: 12 }) as AccessDurationPolicy,
    )
    const startsAt = data.startsAt ? new Date(String(data.startsAt)) : new Date()
    data.startsAt = startsAt.toISOString()
    data.accessPolicySnapshot = snapshotAccessPolicy({
      courseId: course.id,
      courseSlug: course.slug,
      policy,
    })
    data.expiresAt = computeExpiresAtUTC(startsAt, policy)?.toISOString() ?? null

    const now = new Date()
    data.status = startsAt.getTime() > now.getTime() ? 'scheduled' : 'active'

    await recordSecurityAudit(
      req.payload,
      'enrollment_granted',
      {
        actorType: 'admin',
        actorId: req.user?.id,
        subjectType: 'enrollment',
        subjectId: `${studentId}:${courseId}`,
        metadata: { courseSlug: course.slug, source: 'manual' },
      },
      req,
    )
  }

  if (operation === 'update' && originalDoc) {
    if (originalDoc.student !== studentId || originalDoc.course !== courseId) {
      throw new Error('Student and course cannot be reassigned on an existing enrollment.')
    }
    if (data.status === 'revoked' && originalDoc.status !== 'revoked') {
      data.revokedAt = new Date().toISOString()
      if (req.user) data.revokedBy = req.user.id
      await recordSecurityAudit(
        req.payload,
        'enrollment_revoked',
        {
          actorType: 'admin',
          actorId: req.user?.id,
          subjectType: 'enrollment',
          subjectId: String(originalDoc.id),
          metadata: { reason: String(data.revocationReason ?? '') },
        },
        req,
      )
    }
    if (
      data.expiresAt &&
      originalDoc.expiresAt &&
      data.expiresAt !== originalDoc.expiresAt &&
      data.status !== 'revoked'
    ) {
      await recordSecurityAudit(
        req.payload,
        'enrollment_extended',
        {
          actorType: 'admin',
          actorId: req.user?.id,
          subjectType: 'enrollment',
          subjectId: String(originalDoc.id),
        },
        req,
      )
    }
  }

  void ENROLLMENTS_COLLECTION
  return data
}