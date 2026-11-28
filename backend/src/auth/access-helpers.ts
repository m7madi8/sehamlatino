import type { PayloadRequest } from 'payload'

import { isAdminOrOwner, isAdminUser } from './admin-roles'
import { isStudentUser } from './student-session'

export function isPrivilegedStaff(req: PayloadRequest): boolean {
  return isAdminOrOwner(req.user)
}

export function studentMatchesRequest(req: PayloadRequest): boolean {
  return isStudentUser(req.user)
}

export function isGuest(req: PayloadRequest): boolean {
  return !isAdminUser(req.user) && !isStudentUser(req.user)
}