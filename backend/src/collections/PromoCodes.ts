import type { CollectionConfig } from 'payload'

import { commerceCreateDenied, commerceDeleteDenied, paymentsRead, ordersUpdateStaffOnly } from '../access/commerce'
import { protectPromoCodeIntegrity } from '../hooks/promo-codes'

export const PromoCodes: CollectionConfig = {
  slug: 'promo-codes',
  labels: { singular: 'Promo code', plural: 'Promo codes' },
  admin: {
    group: 'COMMERCE',
    useAsTitle: 'code',
    defaultColumns: ['code', 'courseSlug', 'percentOff', 'enabled', 'maxTotalRedemptions'],
    description: 'Checkout promo codes. 100% codes settle internally without Hyp.',
  },
  access: {
    create: commerceCreateDenied,
    read: paymentsRead,
    update: ordersUpdateStaffOnly,
    delete: commerceDeleteDenied,
  },
  timestamps: true,
  hooks: {
    beforeChange: [protectPromoCodeIntegrity],
  },
  graphQL: { disableMutations: true },
  indexes: [{ fields: ['code'], unique: true }],
  fields: [
    {
      name: 'code',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: { readOnly: true },
    },
    {
      name: 'courseSlug',
      type: 'text',
      required: true,
      index: true,
      admin: { readOnly: true },
    },
    {
      name: 'percentOff',
      type: 'number',
      required: true,
      min: 1,
      max: 100,
      admin: { readOnly: true },
    },
    {
      name: 'enabled',
      type: 'checkbox',
      required: true,
      defaultValue: true,
    },
    {
      name: 'maxRedemptionsPerStudent',
      type: 'number',
      required: true,
      defaultValue: 1,
      min: 1,
      admin: { readOnly: true },
    },
    {
      name: 'maxTotalRedemptions',
      type: 'number',
      min: 1,
      admin: { readOnly: true, description: 'Empty means no global cap.' },
    },
    {
      name: 'notes',
      type: 'textarea',
      admin: { readOnly: true },
    },
  ],
}
