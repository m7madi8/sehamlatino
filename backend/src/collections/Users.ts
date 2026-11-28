import type { CollectionConfig } from 'payload'

import { usersCreate, usersDelete, usersRead, usersUpdate } from '../access/users'
import { isOwner } from '../auth/admin-roles'
import {
  assignFirstUserAsOwner,
  auditAdminChanges,
  protectLastOwner,
  protectUserRoleChanges,
} from '../hooks/users'

import { isDeployedEnvironment } from '@/lib/app-env'

const secureCookies = isDeployedEnvironment()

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
    },
    tokenExpiration: 60 * 60 * 24 * 7,
  },
  access: {
    create: usersCreate,
    read: usersRead,
    update: usersUpdate,
    delete: usersDelete,
  },
  hooks: {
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
          return isOwner(req.user)
        },
        update: ({ req }) => isOwner(req.user),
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