import type { Access } from 'payload'

import { isPrivilegedStaff } from '@/auth/access-helpers'
import { isOwner } from '@/auth/admin-roles'
import { isDesignatedStaffEmail, staffAllowlistActive } from '@/lib/staff-allowlist'

export const usersRead: Access = ({ req }) => isPrivilegedStaff(req)

export const usersCreate: Access = async ({ req }) => {
  const { totalDocs } = await req.payload.count({ collection: 'users' })
  if (totalDocs === 0) return true
  if (staffAllowlistActive()) return false

  return isOwner(req.user)
}

export const usersUpdate: Access = ({ req }) => isPrivilegedStaff(req)

export const usersDelete: Access = ({ req }) =>
  Boolean(isOwner(req.user) && (!staffAllowlistActive() || isDesignatedStaffEmail(req.user?.email)))