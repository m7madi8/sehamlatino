import type { Access } from 'payload'

import { isPrivilegedStaff, studentMatchesRequest } from '@/auth/access-helpers'

/** Progress is written only through the Academy API — not direct student Payload REST. */
export const lessonProgressCreate: Access = ({ req }) => isPrivilegedStaff(req)
export const lessonProgressUpdate: Access = ({ req }) => isPrivilegedStaff(req)
export const lessonProgressDelete: Access = () => false

export const lessonProgressRead: Access = ({ req }) => {
  if (isPrivilegedStaff(req)) return true
  if (studentMatchesRequest(req)) {
    return { student: { equals: req.user?.id } }
  }
  return false
}