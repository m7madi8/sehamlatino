import type { PayloadRequest } from 'payload'

import type { AdminRole } from '@/lib/constants'
import type { User } from '@/payload-types'

export function isAdminUser(
  user: PayloadRequest['user'] | null | undefined,
): user is User {
  return Boolean(user && 'role' in user)
}

export function isOwner(user: PayloadRequest['user'] | null | undefined): boolean {
  return isAdminUser(user) && user.role === 'owner'
}

export function isAdminOrOwner(user: PayloadRequest['user'] | null | undefined): boolean {
  return isAdminUser(user) && (user.role === 'owner' || user.role === 'admin')
}

export function adminHasRole(user: PayloadRequest['user'], roles: AdminRole[]): boolean {
  return isAdminUser(user) && roles.includes(user.role as AdminRole)
}