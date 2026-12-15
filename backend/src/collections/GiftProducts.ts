import type { CollectionConfig } from 'payload'

import {
  giftProductsReadStaff,
  giftProductsWriteStaff,
} from '../access/gifts'
import { isPrivilegedStaff } from '@/auth/access-helpers'
import { DISPLAY_CURRENCIES } from '@/lib/catalog-currency'
import {
  GIFT_FULFILLMENT_MODES,
  GIFT_PRODUCT_STATUSES,
  GIFT_TYPES,
} from '@/lib/gift-constants'
import { auditGiftProductChange } from '@/hooks/gift-audit'
import { assertGiftPricingMinorInteger } from '@/hooks/money-minor'

export const GiftProducts: CollectionConfig = {
  slug: 'gift-products',
  labels: { singular: 'Gift product', plural: 'Gift products' },
  admin: {
    group: 'COMMERCE',
    useAsTitle: 'slug',
    defaultColumns: ['slug', 'giftType', 'status', 'fulfillmentMode', 'sortOrder', 'updatedAt'],
    description: 'Catalog gifts — prices are authoritative; checkout remains disabled until payment verification.',
  },
  access: {
    create: giftProductsWriteStaff,
    read: giftProductsReadStaff,
    update: giftProductsWriteStaff,
    delete: ({ req }) => isPrivilegedStaff(req),
  },
  timestamps: true,
  graphQL: { disableMutations: true },
  hooks: {
    beforeChange: [assertGiftPricingMinorInteger],
    afterChange: [auditGiftProductChange],
  },
  fields: [
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: { description: 'Stable slug (matches gift modal mapping).' },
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
      name: 'giftType',
      type: 'select',
      required: true,
      options: GIFT_TYPES.map((v) => ({ label: v, value: v })),
      index: true,
    },
    {
      name: 'relatedCourse',
      type: 'relationship',
      relationTo: 'courses',
      admin: { description: 'Required for digital_course gifts (online course enrollment).' },
    },
    {
      name: 'coverImage',
      type: 'upload',
      relationTo: 'media',
    },
    {
      name: 'pricing',
      type: 'array',
      admin: { description: 'Minor units — authoritative server pricing only.' },
      fields: [
        {
          name: 'currency',
          type: 'select',
          required: true,
          options: DISPLAY_CURRENCIES.map((c) => ({ label: c, value: c })),
        },
        { name: 'amountMinor', type: 'number', required: true, min: 0 },
        {
          name: 'purchasable',
          type: 'checkbox',
          defaultValue: false,
          admin: { description: 'Remains false until client enables verified gift checkout.' },
        },
      ],
    },
    {
      name: 'availability',
      type: 'group',
      fields: [
        {
          name: 'commercialReady',
          type: 'checkbox',
          defaultValue: false,
        },
        {
          name: 'publicListing',
          type: 'checkbox',
          defaultValue: true,
        },
      ],
    },
    {
      name: 'fulfillmentMode',
      type: 'select',
      required: true,
      options: GIFT_FULFILLMENT_MODES.map((v) => ({ label: v, value: v })),
    },
    {
      name: 'redemptionPolicy',
      type: 'textarea',
      admin: { description: 'Business notes — not enforced until approved.' },
    },
    {
      name: 'expirationPolicy',
      type: 'textarea',
      admin: { description: 'Business notes — voucher expiry set at issuance when approved.' },
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      options: GIFT_PRODUCT_STATUSES.map((v) => ({ label: v, value: v })),
      index: true,
    },
    { name: 'sortOrder', type: 'number', defaultValue: 10, index: true },
    {
      name: 'modalProgramValue',
      type: 'text',
      admin: { description: 'Matches gift modal radio value when wired.' },
    },
  ],
}