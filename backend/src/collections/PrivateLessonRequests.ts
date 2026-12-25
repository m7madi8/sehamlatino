import type { CollectionConfig } from 'payload'

import { privateLessonsStaffOnly } from '../access/private-lessons'
import { isPrivilegedStaff } from '@/auth/access-helpers'
import { DISPLAY_CURRENCIES } from '@/lib/catalog-currency'
import { PRIVATE_LESSON_REQUEST_STATUSES } from '@/lib/private-lesson-constants'
import {
  validatePrivateLessonRequestChange,
  validatePrivateLessonRequestDelete,
} from '@/hooks/private-lesson-requests'

export const PrivateLessonRequests: CollectionConfig = {
  slug: 'private-lesson-requests',
  labels: {
    singular: 'Private lesson request',
    plural: 'Private lesson requests',
  },
  admin: {
    group: 'COMMERCE',
    useAsTitle: 'requestReference',
    defaultColumns: ['requestReference', 'status', 'fullName', 'email', 'createdAt'],
    description: 'Guest private lesson / package requests — staff approval workflow.',
  },
  access: {
    create: () => false,
    read: privateLessonsStaffOnly,
    update: privateLessonsStaffOnly,
    delete: ({ req }) => isPrivilegedStaff(req),
  },
  graphQL: { disableMutations: true },
  timestamps: true,
  hooks: {
    beforeChange: [validatePrivateLessonRequestChange],
    beforeDelete: [validatePrivateLessonRequestDelete],
  },
  indexes: [
    { fields: ['requestReference'], unique: true },
    { fields: ['idempotencyKey'], unique: true },
    { fields: ['email'] },
    { fields: ['whatsappE164'] },
    { fields: ['status'] },
  ],
  fields: [
    {
      name: 'requestReference',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: { readOnly: true },
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'new',
      options: PRIVATE_LESSON_REQUEST_STATUSES.map((v) => ({ label: v, value: v })),
      index: true,
    },
    {
      name: 'fullName',
      type: 'text',
      required: true,
    },
    {
      name: 'email',
      type: 'email',
      required: true,
      index: true,
    },
    {
      name: 'whatsappCountryCode',
      type: 'text',
      required: true,
      admin: { description: 'E.g. +972' },
    },
    {
      name: 'whatsappNationalNumber',
      type: 'text',
      required: true,
    },
    {
      name: 'whatsappE164',
      type: 'text',
      required: true,
      index: true,
      admin: { readOnly: true },
    },
    {
      name: 'offering',
      type: 'relationship',
      relationTo: 'private-lesson-offerings',
      required: true,
      index: true,
    },
    {
      name: 'offeringSnapshot',
      type: 'group',
      admin: { readOnly: true },
      fields: [
        { name: 'offeringId', type: 'number' },
        { name: 'slug', type: 'text' },
        { name: 'title', type: 'text' },
        { name: 'sessionCount', type: 'number' },
        { name: 'snapshottedAt', type: 'date' },
      ],
    },
    {
      name: 'customerNotes',
      type: 'textarea',
      maxLength: 4000,
    },
    {
      name: 'preferredLocale',
      type: 'select',
      required: true,
      defaultValue: 'ar',
      options: [
        { label: 'Arabic', value: 'ar' },
        { label: 'English', value: 'en' },
      ],
    },
    {
      name: 'linkedStudent',
      type: 'relationship',
      relationTo: 'students',
      admin: { description: 'Optional link when email matches an existing student (no auto profile creation).' },
    },
    {
      name: 'internalNotes',
      type: 'textarea',
      maxLength: 8000,
      access: {
        read: ({ req }) => isPrivilegedStaff(req),
        update: ({ req }) => isPrivilegedStaff(req),
      },
    },
    {
      name: 'customerRejectionReason',
      type: 'textarea',
      maxLength: 2000,
      access: {
        read: ({ req }) => isPrivilegedStaff(req),
        update: ({ req }) => isPrivilegedStaff(req),
      },
      admin: { description: 'Shown to customer in future rejection email (Phase 2D).' },
    },
    {
      name: 'approvalSnapshot',
      type: 'group',
      admin: {
        readOnly: true,
        description: 'Staff-set pricing & agreement — never from public forms.',
      },
      fields: [
        { name: 'finalPriceMinor', type: 'number', min: 1 },
        {
          name: 'currency',
          type: 'select',
          options: DISPLAY_CURRENCIES.map((c) => ({ label: c, value: c })),
        },
        { name: 'agreementDetails', type: 'textarea', maxLength: 4000 },
        { name: 'approvedAt', type: 'date' },
        { name: 'approvedBy', type: 'relationship', relationTo: 'users' },
      ],
    },
    {
      name: 'reviewStartedAt',
      type: 'date',
      admin: { readOnly: true },
    },
    {
      name: 'contactedAt',
      type: 'date',
      admin: { readOnly: true },
    },
    {
      name: 'rejectedAt',
      type: 'date',
      admin: { readOnly: true },
    },
    {
      name: 'rejectedBy',
      type: 'relationship',
      relationTo: 'users',
      admin: { readOnly: true },
    },
    {
      name: 'statusHistory',
      type: 'array',
      admin: { readOnly: true },
      fields: [
        { name: 'fromStatus', type: 'text' },
        { name: 'toStatus', type: 'text', required: true },
        { name: 'changedAt', type: 'date', required: true },
        { name: 'actorId', type: 'number' },
        { name: 'note', type: 'text' },
      ],
    },
    {
      name: 'idempotencyKey',
      type: 'text',
      unique: true,
      index: true,
      admin: { readOnly: true },
    },
  ],
}