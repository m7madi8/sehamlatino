import type { CollectionConfig } from 'payload'

import { catalogCreate, catalogDelete, catalogRead, catalogUpdate } from '../access/catalog'
import { auditCourseChanges, normalizeCourseSlug, validateCourseBusinessRules } from '../hooks/courses'
import { DISPLAY_CURRENCIES } from '@/lib/catalog-currency'
import { ACCESS_DURATION_KINDS } from '@/lib/catalog-access-duration'
import { AUDIENCE_ELIGIBILITY_VALUES } from '@/lib/audience-eligibility'
import { SERVICE_PRICING_MODES } from '@/lib/registration-constants'

export const Courses: CollectionConfig = {
  slug: 'courses',
  labels: { singular: 'Course', plural: 'Courses' },
  admin: {
    group: 'ACADEMY',
    useAsTitle: 'slug',
    defaultColumns: ['title', 'slug', 'status', 'featured', 'sortOrder', 'updatedAt'],
    listSearchableFields: ['slug', 'title'],
    description: 'Academy catalog courses — manage Arabic and English storefront copy separately from lessons.',
  },
  access: {
    create: catalogCreate,
    read: catalogRead,
    update: catalogUpdate,
    delete: catalogDelete,
  },
  timestamps: true,
  hooks: {
    beforeChange: [normalizeCourseSlug, validateCourseBusinessRules, auditCourseChanges],
  },
  graphQL: {
    disableMutations: true,
  },
  fields: [
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Overview',
          fields: [
            {
              name: 'slug',
              type: 'text',
              required: true,
              unique: true,
              index: true,
              admin: { description: 'URL-safe identifier, e.g. bachata-lady-style' },
            },
            {
              name: 'level',
              type: 'select',
              defaultValue: 'beginner',
              options: [
                { label: 'Beginner', value: 'beginner' },
                { label: 'Intermediate', value: 'intermediate' },
                { label: 'Advanced', value: 'advanced' },
              ],
            },
            {
              name: 'courseType',
              type: 'select',
              defaultValue: 'online_program',
              options: [
                { label: 'Online program', value: 'online_program' },
                { label: 'Combination', value: 'combination' },
              ],
            },
            {
              name: 'instructor',
              type: 'text',
              defaultValue: 'Seham Latino',
            },
            {
              name: 'sortOrder',
              type: 'number',
              defaultValue: 100,
              index: true,
            },
            {
              name: 'featured',
              type: 'checkbox',
              defaultValue: false,
              index: true,
            },
          ],
        },
        {
          label: 'Content (AR / EN)',
          description: 'Use the locale switcher in the admin bar for Arabic and English copy.',
          fields: [
            { name: 'title', type: 'text', required: true, localized: true },
            { name: 'subtitle', type: 'text', localized: true },
            { name: 'shortDescription', type: 'textarea', localized: true },
            { name: 'description', type: 'textarea', localized: true },
          ],
        },
        {
          label: 'Pricing & access',
          fields: [
            {
              name: 'pricing',
              type: 'array',
              minRows: 0,
              fields: [
                {
                  name: 'currency',
                  type: 'select',
                  required: true,
                  options: DISPLAY_CURRENCIES.map((c) => ({ label: c, value: c })),
                },
                {
                  name: 'amountMinor',
                  type: 'number',
                  required: true,
                  admin: { description: 'Integer minor units (agorot, cents, euro cents).' },
                },
                {
                  name: 'enabled',
                  type: 'checkbox',
                  defaultValue: true,
                },
                {
                  name: 'acceptedForPayment',
                  type: 'checkbox',
                  defaultValue: false,
                  admin: {
                    description:
                      'Displayed price can be enabled without being accepted for checkout until the gateway supports it.',
                  },
                },
              ],
            },
            {
              name: 'accessDuration',
              type: 'group',
              fields: [
                {
                  name: 'kind',
                  type: 'select',
                  required: true,
                  defaultValue: 'calendar_months',
                  options: ACCESS_DURATION_KINDS.map((k) => ({
                    label:
                      k === 'calendar_months'
                        ? 'Calendar months'
                        : k === 'fixed_days'
                          ? 'Fixed days'
                          : 'Lifetime',
                    value: k,
                  })),
                },
                {
                  name: 'value',
                  type: 'number',
                  admin: {
                    description: 'Use 12 for the marketed 12 calendar months commitment (not the same as 365 days).',
                  },
                },
              ],
            },
          ],
        },
        {
          label: 'Publication',
          fields: [
            {
              name: 'status',
              type: 'select',
              required: true,
              defaultValue: 'draft',
              index: true,
              options: [
                { label: 'Draft', value: 'draft' },
                { label: 'Coming soon', value: 'coming_soon' },
                { label: 'Published', value: 'published' },
                { label: 'Archived', value: 'archived' },
              ],
            },
            {
              name: 'visibility',
              type: 'select',
              required: true,
              defaultValue: 'private',
              index: true,
              options: [
                { label: 'Private (staff only)', value: 'private' },
                { label: 'Public catalog', value: 'public' },
              ],
            },
            {
              name: 'audienceEligibility',
              type: 'select',
              required: true,
              defaultValue: 'all',
              options: AUDIENCE_ELIGIBILITY_VALUES.map((v) => ({ label: v, value: v })),
            },
            {
              name: 'registrationPricingMode',
              type: 'select',
              required: true,
              defaultValue: 'fixed',
              options: SERVICE_PRICING_MODES.map((v) => ({ label: v, value: v })),
              admin: {
                description: 'fixed uses catalog pricing after approval; quote_required needs staff price.',
              },
            },
            {
              name: 'purchasable',
              type: 'checkbox',
              defaultValue: false,
              admin: {
                description:
                  'When true, published course accepts registrations (payment after staff approval).',
              },
            },
            {
              name: 'publishedAt',
              type: 'date',
              admin: { date: { pickerAppearance: 'dayAndTime' } },
            },
            {
              name: 'catalogReady',
              type: 'checkbox',
              defaultValue: false,
              admin: {
                readOnly: true,
                description: 'Set automatically when publication rules pass.',
              },
            },
            {
              name: 'commercialReady',
              type: 'checkbox',
              defaultValue: false,
              admin: {
                readOnly: true,
                description: 'Requires payment + enrollment phases — never auto-enabled in Phase 04.',
              },
            },
          ],
        },
      ],
    },
  ],
}