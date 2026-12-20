import type { CollectionConfig } from 'payload'

import { studentsCreate, studentsDelete, studentsRead, studentsUpdate } from '../access/students'
import { isPrivilegedStaff } from '../auth/access-helpers'
import { normalizeStudentEmail, protectStudentProtectedFields, trackStudentLogin } from '../hooks/students'

import { isDeployedEnvironment } from '@/lib/app-env'
import { resolveStudentCookieDomain } from '@/lib/cookie-domain'
import { STUDENT_SESSION_TTL_SECONDS } from '@/lib/constants'

const secureCookies = isDeployedEnvironment()

function studentCookieDomain(): string | undefined {
  try {
    return resolveStudentCookieDomain()
  } catch {
    return undefined
  }
}

export const Students: CollectionConfig = {
  slug: 'students',
  labels: {
    singular: 'Student',
    plural: 'Students',
  },
  admin: {
    group: 'PEOPLE',
    useAsTitle: 'email',
    defaultColumns: ['email', 'firstName', 'lastName', 'accountStatus', 'createdAt'],
    listSearchableFields: ['email', 'firstName', 'lastName'],
    description: 'Academy student accounts — not CMS administrators.',
  },
  auth: {
    cookies: {
      secure: secureCookies,
      sameSite: 'Lax',
      domain: studentCookieDomain(),
    },
    tokenExpiration: STUDENT_SESSION_TTL_SECONDS,
    maxLoginAttempts: 5,
    lockTime: 600 * 1000,
    verify: process.env.APP_ENV === 'test' ? false : {},
    forgotPassword: {},
  },
  access: {
    admin: ({ req }) => isPrivilegedStaff(req),
    create: studentsCreate,
    read: studentsRead,
    update: studentsUpdate,
    delete: studentsDelete,
  },
  hooks: {
    beforeChange: [normalizeStudentEmail, protectStudentProtectedFields],
    afterLogin: [trackStudentLogin],
  },
  graphQL: {
    disableMutations: true,
  },
  fields: [
    {
      name: 'firstName',
      type: 'text',
      required: false,
    },
    {
      name: 'lastName',
      type: 'text',
      required: false,
    },
    {
      name: 'phone',
      type: 'text',
    },
    {
      name: 'preferredLanguage',
      type: 'select',
      defaultValue: 'ar',
      options: [
        { label: 'Arabic', value: 'ar' },
        { label: 'English', value: 'en' },
      ],
    },
    {
      name: 'accountStatus',
      type: 'select',
      required: true,
      defaultValue: 'active',
      options: [
        { label: 'Active', value: 'active' },
        { label: 'Suspended', value: 'suspended' },
      ],
      access: {
        create: ({ req }) => isPrivilegedStaff(req),
        update: ({ req }) => isPrivilegedStaff(req),
      },
    },
    {
      name: 'lastLoginAt',
      type: 'date',
      admin: {
        readOnly: true,
      },
      access: {
        update: () => false,
      },
    },
    {
      name: 'avatarUrl',
      type: 'text',
      admin: {
        description: 'HTTPS profile image URL (typically Google). Not an uploaded file.',
      },
      access: {
        update: ({ req }) => isPrivilegedStaff(req),
      },
    },
    {
      name: 'googleSubject',
      type: 'text',
      unique: true,
      index: true,
      admin: {
        position: 'sidebar',
        readOnly: true,
        description: 'Stable Google `sub` identifier — not an email address.',
      },
      access: {
        read: ({ req }) => isPrivilegedStaff(req),
        create: () => false,
        update: () => false,
      },
    },
  ],
}