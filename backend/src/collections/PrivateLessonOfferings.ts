import type { CollectionConfig } from 'payload'

import {
  privateLessonsNoPublicCreate,
  privateLessonsNoPublicRead,
  privateLessonsStaffOnly,
} from '../access/private-lessons'
import { PRIVATE_LESSON_OFFERING_STATUSES } from '@/lib/private-lesson-constants'

export const PrivateLessonOfferings: CollectionConfig = {
  slug: 'private-lesson-offerings',
  labels: {
    singular: 'Private lesson offering',
    plural: 'Private lesson offerings',
  },
  admin: {
    group: 'COMMERCE',
    useAsTitle: 'slug',
    defaultColumns: ['slug', 'status', 'sessionCount', 'sortOrder', 'updatedAt'],
    description: 'Requestable private lesson packages — public site shows titles only (no list prices).',
  },
  access: {
    create: privateLessonsStaffOnly,
    read: privateLessonsStaffOnly,
    update: privateLessonsStaffOnly,
    delete: privateLessonsStaffOnly,
  },
  graphQL: { disableMutations: true },
  timestamps: true,
  fields: [
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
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
      name: 'sessionCount',
      type: 'number',
      required: true,
      min: 1,
      admin: { description: 'Number of sessions in this package.' },
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      options: PRIVATE_LESSON_OFFERING_STATUSES.map((v) => ({ label: v, value: v })),
      index: true,
    },
    {
      name: 'sortOrder',
      type: 'number',
      defaultValue: 100,
      index: true,
    },
  ],
}