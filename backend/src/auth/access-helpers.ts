import type { PayloadRequest } from 'payload'

import { isDesignatedStaffEmail, staffAllowlistActive } from '@/lib/staff-allowlist'

import { isAdminOrOwner, isAdminUser } from './admin-roles'
import { isStudentUser } from './student-session'

function staffEmail(req: PayloadRequest): string | null {
  const user = req.user
  if (!user || !('email' in user) || typeof user.email !== 'string') return null
  return user.email
}

export function isPrivilegedStaff(req: PayloadRequest): boolean {
  if (!isAdminOrOwner(req.user)) return false
  if (!staffAllowlistActive()) return true
  return isDesignatedStaffEmail(staffEmail(req))
}

export function studentMatchesRequest(req: PayloadRequest): boolean {
  return isStudentUser(req.user)
}

export function isGuest(req: PayloadRequest): boolean {
  return !isAdminUser(req.user) && !isStudentUser(req.user)
}