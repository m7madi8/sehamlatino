'use server'

import { withStaffPayload } from '@/academy-os/actions/staff'
import { safeRevalidate } from '@/academy-os/lib/revalidate'
import { ENROLLMENTS_COLLECTION } from '@/lib/constants'

export async function grantManualEnrollment(studentId: number, courseId: number) {
  return withStaffPayload(async ({ payload, user }) => {
    await payload.create({
      collection: ENROLLMENTS_COLLECTION,
      data: {
        student: studentId,
        course: courseId,
        source: 'manual',
        startsAt: new Date().toISOString(),
        status: 'active',
      },
      user,
      overrideAccess: false,
    })
    safeRevalidate('/os/enrollments')
    safeRevalidate('/os/students')
    return { ok: true as const }
  })
}

export async function revokeEnrollment(enrollmentId: number, reason: string) {
  return withStaffPayload(async ({ payload, user }) => {
    await payload.update({
      collection: ENROLLMENTS_COLLECTION,
      id: enrollmentId,
      data: { status: 'revoked', revocationReason: reason || 'administrative' },
      user,
      overrideAccess: false,
    })
    safeRevalidate('/os/enrollments')
    safeRevalidate('/os/students')
    return { ok: true as const }
  })
}

export async function extendEnrollment(enrollmentId: number, expiresAtIso: string) {
  return withStaffPayload(async ({ payload, user }) => {
    await payload.update({
      collection: ENROLLMENTS_COLLECTION,
      id: enrollmentId,
      data: { expiresAt: expiresAtIso },
      user,
      overrideAccess: false,
    })
    safeRevalidate('/os/enrollments')
    safeRevalidate('/os/students')
    return { ok: true as const }
  })
}