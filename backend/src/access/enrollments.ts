import type { Access } from 'payload'

import { isPrivilegedStaff, studentMatchesRequest } from '@/auth/access-helpers'

export const enrollmentsCreate: Access = ({ req }) => isPrivilegedStaff(req)
export const enrollmentsDelete: Access = () => false

export const enrollmentsRead: Access = ({ req }) => {
  if (isPrivilegedStaff(req)) return true
  if (studentMatchesRequest(req)) {
    return { student: { equals: req.user?.id } }
  }
  return false
}

export const enrollmentsUpdate: Access = ({ req }) => isPrivilegedStaff(req)