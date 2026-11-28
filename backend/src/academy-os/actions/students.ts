'use server'

import { revalidatePath } from 'next/cache'

import { withStaffPayload } from '@/academy-os/actions/staff'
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
    revalidatePath('/os/students')
    revalidatePath(`/os/students/${studentId}`)
    return { ok: true as const }
  })
}