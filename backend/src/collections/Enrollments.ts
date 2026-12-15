import type { CollectionConfig } from 'payload'

import {
  enrollmentsCreate,
  enrollmentsDelete,
  enrollmentsRead,
  enrollmentsUpdate,
} from '../access/enrollments'
import { protectEnrollmentFields, validateEnrollmentChange } from '../hooks/enrollments'
import { isPrivilegedStaff } from '@/auth/access-helpers'
import { ACCESS_DURATION_KINDS } from '@/lib/catalog-access-duration'

export const Enrollments: CollectionConfig = {
  slug: 'enrollments',
  labels: { singular: 'Enrollment', plural: 'Enrollments' },
  admin: {
    group: 'ACADEMY',
    useAsTitle: 'id',
    defaultColumns: ['student', 'course', 'status', 'startsAt', 'expiresAt', 'source', 'updatedAt'],
    description: 'Student course entitlements — grants are auditable and historically preserved.',
  },
  access: {
    create: enrollmentsCreate,
    read: enrollmentsRead,
    update: enrollmentsUpdate,
    delete: enrollmentsDelete,
  },
  timestamps: true,
  hooks: {
    beforeChange: [protectEnrollmentFields, validateEnrollmentChange],
  },
  graphQL: {
    disableMutations: true,
  },
  fields: [
    {
      name: 'student',
      type: 'relationship',
      relationTo: 'students',
      required: true,
      index: true,
    },
    {
      name: 'course',
      type: 'relationship',
      relationTo: 'courses',
      required: true,
      index: true,
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'active',
      index: true,
      options: [
        { label: 'Scheduled', value: 'scheduled' },
        { label: 'Active', value: 'active' },
        { label: 'Expired', value: 'expired' },
        { label: 'Revoked', value: 'revoked' },
      ],
      admin: {
        description:
          'Persisted state. Natural expiry is persisted as `expired` so at most one scheduled/active row exists per student+course; historical expired/revoked rows are retained.',
      },
    },
    {
      name: 'source',
      type: 'select',
      required: true,
      defaultValue: 'manual',
      index: true,
      options: [
        { label: 'Manual grant', value: 'manual' },
        { label: 'Purchase (reserved)', value: 'purchase' },
        { label: 'Gift (reserved)', value: 'gift' },
        { label: 'Migration (reserved)', value: 'migration' },
      ],
      access: {
        update: ({ req }) => isPrivilegedStaff(req),
      },
    },
    {
      name: 'sourceReference',
      type: 'text',
      unique: true,
      index: true,
      admin: {
        description: 'Idempotency key for future payment/gift fulfillment.',
      },
      access: {
        update: ({ req }) => isPrivilegedStaff(req),
      },
    },
    {
      name: 'startsAt',
      type: 'date',
      required: true,
      admin: { date: { pickerAppearance: 'dayAndTime' } },
    },
    {
      name: 'expiresAt',
      type: 'date',
      admin: {
        date: { pickerAppearance: 'dayAndTime' },
        description: 'Null when lifetime access was snapshotted.',
      },
    },
    {
      name: 'grantedAt',
      type: 'date',
      admin: { readOnly: true },
    },
    {
      name: 'grantedBy',
      type: 'relationship',
      relationTo: 'users',
      admin: { readOnly: true },
    },
    {
      name: 'revokedAt',
      type: 'date',
      admin: { readOnly: true },
    },
    {
      name: 'revokedBy',
      type: 'relationship',
      relationTo: 'users',
      admin: { readOnly: true },
    },
    {
      name: 'revocationReason',
      type: 'textarea',
      access: {
        read: ({ req }) => isPrivilegedStaff(req),
      },
    },
    {
      name: 'accessPolicySnapshot',
      type: 'group',
      admin: { readOnly: true },
      fields: [
        { name: 'kind', type: 'select', options: ACCESS_DURATION_KINDS.map((k) => ({ label: k, value: k })) },
        { name: 'value', type: 'number' },
        { name: 'courseId', type: 'number' },
        { name: 'courseSlug', type: 'text' },
        { name: 'snapshottedAt', type: 'date' },
      ],
    },
    {
      name: 'adminNotes',
      type: 'textarea',
      access: {
        read: ({ req }) => isPrivilegedStaff(req),
        update: ({ req }) => isPrivilegedStaff(req),
      },
    },
  ],
}