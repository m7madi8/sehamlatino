'use server'

import { revalidatePath } from 'next/cache'

import { withStaffPayload } from '@/academy-os/actions/staff'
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
    revalidatePath('/os/enrollments')
    revalidatePath('/os/students')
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
    revalidatePath('/os/enrollments')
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
    revalidatePath('/os/enrollments')
    return { ok: true as const }
  })
}