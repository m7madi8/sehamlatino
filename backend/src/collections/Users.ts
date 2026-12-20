import type { CollectionConfig, PayloadRequest } from 'payload'

import { usersCreate, usersDelete, usersRead, usersUpdate } from '../access/users'
import { isAdminOrOwner, isOwner } from '../auth/admin-roles'
import {
  assignFirstUserAsOwner,
  auditAdminChanges,
  protectLastOwner,
  protectUserRoleChanges,
  rejectUndesignatedStaffLogin,
  rejectUndesignatedStaffMe,
  rejectUndesignatedStaffRefresh,
} from '../hooks/users'
import { isDesignatedStaffEmail, staffAllowlistActive } from '../lib/staff-allowlist'

import { isDeployedEnvironment } from '@/lib/app-env'
import { resolveStudentCookieDomain } from '@/lib/cookie-domain'

const secureCookies = isDeployedEnvironment()

function adminCookieDomain(): string | undefined {
  try {
    return resolveStudentCookieDomain()
  } catch {
    return undefined
  }
}

function canAssignStaffRole(req: PayloadRequest): boolean {
  if (!isOwner(req.user)) return false
  if (!staffAllowlistActive()) return true
  const email = req.user && 'email' in req.user ? req.user.email : null
  return isDesignatedStaffEmail(typeof email === 'string' ? email : null)
}

export const Users: CollectionConfig = {
  slug: 'users',
  admin: {
    group: 'SYSTEM',
    useAsTitle: 'email',
  },
  auth: {
    cookies: {
      secure: secureCookies,
      sameSite: 'Lax',
      domain: adminCookieDomain(),
    },
    tokenExpiration: 60 * 60 * 24 * 7,
  },
  access: {
    admin: ({ req }) => {
      if (!isAdminOrOwner(req.user)) return false
      if (!staffAllowlistActive()) return true
      return isDesignatedStaffEmail(req.user?.email)
    },
    create: usersCreate,
    read: usersRead,
    update: usersUpdate,
    delete: usersDelete,
  },
  hooks: {
    beforeLogin: [rejectUndesignatedStaffLogin],
    me: [rejectUndesignatedStaffMe],
    refresh: [rejectUndesignatedStaffRefresh],
    beforeChange: [assignFirstUserAsOwner, protectUserRoleChanges],
    afterChange: [auditAdminChanges],
    beforeDelete: [protectLastOwner],
  },
  fields: [
    {
      name: 'role',
      type: 'select',
      required: true,
      defaultValue: 'admin',
      options: [
        { label: 'Owner', value: 'owner' },
        { label: 'Administrator', value: 'admin' },
      ],
      access: {
        create: ({ req }) => {
          const total = req?.context?.bootstrapUserCount
          if (total === 0) return true
          return canAssignStaffRole(req)
        },
        update: ({ req }) => canAssignStaffRole(req),
      },
      admin: {
        description: 'Only owners may assign roles. The first bootstrap user becomes owner.',
      },
    },
    {
      name: 'displayName',
      type: 'text',
      label: 'Display name',
    },
  ],
}