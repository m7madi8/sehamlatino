import type { Access } from 'payload'

import { isOwner } from '@/auth/admin-roles'
import { isPrivilegedStaff } from '@/auth/access-helpers'

export const usersRead: Access = ({ req }) => isPrivilegedStaff(req)

export const usersCreate: Access = async ({ req }) => {
  const { totalDocs } = await req.payload.count({ collection: 'users' })
  if (totalDocs === 0) return true

  return isOwner(req.user)
}

export const usersUpdate: Access = ({ req }) => isPrivilegedStaff(req)

export const usersDelete: Access = ({ req }) => isOwner(req.user)