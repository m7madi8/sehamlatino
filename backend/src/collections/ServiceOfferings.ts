import type { CollectionConfig } from 'payload'

import { privateLessonsStaffOnly } from '../access/private-lessons'
import { DISPLAY_CURRENCIES } from '@/lib/catalog-currency'
import { AUDIENCE_ELIGIBILITY_VALUES } from '@/lib/audience-eligibility'
import {
  SERVICE_OFFERING_KINDS,
  SERVICE_OFFERING_STATUSES,
  SERVICE_PRICING_MODES,
} from '@/lib/registration-constants'

export const ServiceOfferings: CollectionConfig = {
  slug: 'service-offerings',
  labels: { singular: 'Service offering', plural: 'Service offerings' },
  admin: {
    group: 'COMMERCE',
    useAsTitle: 'slug',
    defaultColumns: ['slug', 'kind', 'status', 'sortOrder', 'updatedAt'],
    description: 'In-person classes, bundles, and self-development — unified registration catalog.',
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
      name: 'kind',
      type: 'select',
      required: true,
      options: SERVICE_OFFERING_KINDS.map((v) => ({ label: v, value: v })),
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
      name: 'audienceEligibility',
      type: 'select',
      required: true,
      defaultValue: 'all',
      options: AUDIENCE_ELIGIBILITY_VALUES.map((v) => ({ label: v, value: v })),
      admin: { description: 'Who may submit a registration for this offering.' },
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
      admin: { description: 'Used when pricingMode is fixed (minor units, e.g. agorot).' },
    },
    {
      name: 'currency',
      type: 'select',
      options: DISPLAY_CURRENCIES.map((c) => ({ label: c, value: c })),
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      options: SERVICE_OFFERING_STATUSES.map((v) => ({ label: v, value: v })),
      index: true,
    },
    { name: 'sortOrder', type: 'number', defaultValue: 100, index: true },
  ],
}