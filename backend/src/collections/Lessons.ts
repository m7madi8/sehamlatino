import type { CollectionConfig } from 'payload'

import { catalogCreate, catalogDelete, catalogRead, catalogUpdate } from '../access/catalog'
import { auditLessonChanges, syncLessonVideoFlags, validateLessonOrder } from '../hooks/lessons'
import { isPrivilegedStaff } from '@/auth/access-helpers'

export const Lessons: CollectionConfig = {
  slug: 'lessons',
  labels: { singular: 'Lesson', plural: 'Lessons' },
  admin: {
    group: 'ACADEMY',
    useAsTitle: 'title',
    defaultColumns: ['title', 'course', 'sortOrder', 'status', 'previewAllowed', 'updatedAt'],
    description: 'Lessons belong to exactly one course. Video playback is configured on Bunny Stream (Phase 06).',
  },
  access: {
    create: catalogCreate,
    read: catalogRead,
    update: catalogUpdate,
    delete: catalogDelete,
  },
  timestamps: true,
  hooks: {
    beforeChange: [syncLessonVideoFlags, validateLessonOrder, auditLessonChanges],
  },
  graphQL: {
    disableMutations: true,
  },
  fields: [
    {
      name: 'course',
      type: 'relationship',
      relationTo: 'courses',
      required: true,
      index: true,
    },
    {
      name: 'title',
      type: 'text',
      required: true,
      localized: true,
    },
    {
      name: 'description',
      type: 'textarea',
      localized: true,
    },
    {
      name: 'sortOrder',
      type: 'number',
      required: true,
      index: true,
      admin: { description: 'Unique positive order within the course (1, 2, 3…).' },
    },
    {
      name: 'durationSeconds',
      type: 'number',
      admin: {
        description:
          'Optional runtime in seconds. The public site advertises ~15–25 minutes per lesson; per-lesson durations are not listed on the static site.',
      },
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Published', value: 'published' },
      ],
    },
    {
      name: 'previewAllowed',
      type: 'checkbox',
      defaultValue: false,
      admin: { description: 'Future marketing previews only — does not grant paid playback.' },
    },
    {
      name: 'thumbnail',
      type: 'upload',
      relationTo: 'media',
    },
    {
      type: 'collapsible',
      label: 'Bunny Stream (Phase 06 playback)',
      fields: [
        {
          name: 'videoProvider',
          type: 'select',
          defaultValue: 'unconfigured',
          options: [
            { label: 'Unconfigured', value: 'unconfigured' },
            { label: 'Bunny Stream', value: 'bunny' },
          ],
        },
        {
          name: 'bunnyVideoId',
          type: 'text',
          admin: {
            description: 'Bunny video GUID — never exposed on public catalog APIs.',
          },
          access: {
            read: ({ req }) => isPrivilegedStaff(req),
            update: ({ req }) => isPrivilegedStaff(req),
          },
        },
        {
          name: 'bunnyLibraryId',
          type: 'text',
          admin: { description: 'Optional library ID if multiple Bunny libraries are used.' },
          access: {
            read: ({ req }) => isPrivilegedStaff(req),
            update: ({ req }) => isPrivilegedStaff(req),
          },
        },
        {
          name: 'videoConfigured',
          type: 'checkbox',
          defaultValue: false,
          admin: { readOnly: true },
        },
        {
          name: 'videoConfigurationStatus',
          type: 'select',
          defaultValue: 'unconfigured',
          options: [
            { label: 'Unconfigured', value: 'unconfigured' },
            { label: 'Configured', value: 'configured' },
          ],
          admin: { readOnly: true },
        },
        {
          name: 'videoVerificationStatus',
          type: 'select',
          defaultValue: 'unverified',
          options: [
            { label: 'Unverified', value: 'unverified' },
            { label: 'Verified', value: 'verified' },
            { label: 'Failed', value: 'failed' },
          ],
          admin: {
            description: 'Populated when staff runs Bunny metadata sync (requires API key).',
          },
        },
        {
          name: 'videoVerifiedAt',
          type: 'date',
          admin: { readOnly: true },
        },
      ],
    },
  ],
}