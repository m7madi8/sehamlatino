import type { Access } from 'payload'

import { isPrivilegedStaff, studentMatchesRequest } from '@/auth/access-helpers'

export const studentsCreate: Access = () => false

export const studentsRead: Access = ({ req }) => {
  if (isPrivilegedStaff(req)) return true
  if (studentMatchesRequest(req)) {
    return { id: { equals: req.user?.id } }
  }
  return false
}

export const studentsUpdate: Access = ({ req }) => {
  if (isPrivilegedStaff(req)) return true
  if (studentMatchesRequest(req)) {
    return { id: { equals: req.user?.id } }
  }
  return false
}

export const studentsDelete: Access = ({ req }) => isPrivilegedStaff(req)