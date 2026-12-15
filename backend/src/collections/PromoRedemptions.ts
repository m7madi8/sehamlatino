import type { CollectionConfig } from 'payload'

import { commerceCreateDenied, commerceDeleteDenied, paymentsRead } from '../access/commerce'

export const PromoRedemptions: CollectionConfig = {
  slug: 'promo-redemptions',
  labels: { singular: 'Promo redemption', plural: 'Promo redemptions' },
  admin: {
    group: 'COMMERCE',
    hidden: true,
    description: 'One row per student per promo code. Written only by checkout settlement.',
  },
  access: {
    create: commerceCreateDenied,
    read: paymentsRead,
    update: commerceCreateDenied,
    delete: commerceDeleteDenied,
  },
  timestamps: true,
  graphQL: { disableQueries: true, disableMutations: true },
  indexes: [{ fields: ['promo', 'student'], unique: true }],
  fields: [
    {
      name: 'promo',
      type: 'relationship',
      relationTo: 'promo-codes',
      required: true,
      index: true,
    },
    {
      name: 'student',
      type: 'relationship',
      relationTo: 'students',
      required: true,
      index: true,
    },
    {
      name: 'order',
      type: 'relationship',
      relationTo: 'orders',
      required: true,
      unique: true,
      index: true,
    },
  ],
}
