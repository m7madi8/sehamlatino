import type { CollectionConfig } from 'payload'

import {
  privateLessonsNoPublicCreate,
  privateLessonsNoPublicRead,
  privateLessonsStaffOnly,
} from '../access/private-lessons'
import { PRIVATE_LESSON_OFFERING_STATUSES } from '@/lib/private-lesson-constants'
import { AUDIENCE_ELIGIBILITY_VALUES } from '@/lib/audience-eligibility'
import { DISPLAY_CURRENCIES } from '@/lib/catalog-currency'
import { SERVICE_PRICING_MODES } from '@/lib/registration-constants'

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
    {
      name: 'audienceEligibility',
      type: 'select',
      required: true,
      defaultValue: 'all',
      options: AUDIENCE_ELIGIBILITY_VALUES.map((v) => ({ label: v, value: v })),
    },
    {
      name: 'pricingMode',
      type: 'select',
      required: true,
      defaultValue: 'quote_required',
      options: SERVICE_PRICING_MODES.map((v) => ({ label: v, value: v })),
    },
    {
      name: 'defaultPriceMinor',
      type: 'number',
      min: 0,
    },
    {
      name: 'currency',
      type: 'select',
      options: DISPLAY_CURRENCIES.map((c) => ({ label: c, value: c })),
    },
  ],
}