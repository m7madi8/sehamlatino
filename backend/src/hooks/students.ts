import type { CollectionAfterLoginHook, CollectionBeforeChangeHook } from 'payload'

import { isPrivilegedStaff } from '@/auth/access-helpers'
import { normalizeEmail } from '@/lib/normalize-email'
import { recordSecurityAudit } from '@/services/audit-log'
import type { Student } from '@/payload-types'

export const normalizeStudentEmail: CollectionBeforeChangeHook<Student> = async ({ data }) => {
  if (typeof data.email === 'string') {
    data.email = normalizeEmail(data.email)
  }
  return data
}

export const protectStudentProtectedFields: CollectionBeforeChangeHook<Student> = async ({
  data,
  operation,
  originalDoc,
  req,
}) => {
  if (operation !== 'update' || !originalDoc) return data

  const allowGoogleSubject = Boolean(req?.context?.allowGoogleSubjectLink)

  if (!isPrivilegedStaff(req)) {
    const cleaned = { ...data }
    delete cleaned.accountStatus
    if (!allowGoogleSubject) delete cleaned.googleSubject
    delete cleaned.email
    return cleaned
  }

  if (
    data.accountStatus &&
    data.accountStatus !== originalDoc.accountStatus &&
    isPrivilegedStaff(req)
  ) {
    const event = data.accountStatus === 'suspended' ? 'student_suspended' : 'student_reactivated'
    await recordSecurityAudit(req.payload, event, {
      actorType: 'admin',
      actorId: req.user?.id,
      subjectType: 'student',
      subjectId: originalDoc.id,
    })
  }

  return data
}

export const trackStudentLogin: CollectionAfterLoginHook<Student> = async ({ user, req }) => {
  await req.payload.db.updateOne({
    collection: 'students',
    where: { id: { equals: user.id } },
    data: { lastLoginAt: new Date().toISOString() },
    req,
  })
}