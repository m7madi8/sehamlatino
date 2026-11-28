'use server'

import { withStaffPayload } from '@/academy-os/actions/staff'
import { safeRevalidate } from '@/academy-os/lib/revalidate'
import { STUDENTS_COLLECTION } from '@/lib/constants'

export async function setStudentAccountStatus(studentId: number, accountStatus: 'active' | 'suspended') {
  return withStaffPayload(async ({ payload, user }) => {
    await payload.update({
      collection: STUDENTS_COLLECTION,
      id: studentId,
      data: { accountStatus },
      user,
      overrideAccess: false,
    })
    safeRevalidate('/os/students')
    safeRevalidate(`/os/students/${studentId}`)
    return { ok: true as const }
  })
}