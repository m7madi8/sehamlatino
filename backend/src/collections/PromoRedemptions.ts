import type { CollectionConfig } from 'payload'

import { commerceCreateDenied, commerceDeleteDenied, paymentsRead } from '../access/commerce'

export const PromoRedemptions: CollectionConfig = {
  slug: 'promo-redemptions',
  labels: { singular: 'Promo redemption', plural: 'Promo redemptions' },
  admin: {
    group: 'COMMERCE',
    hidden: true,
    description: 'Written at checkout — one row per order; repeat promos may have many rows per student.',
  },
  access: {
    create: commerceCreateDenied,
    read: paymentsRead,
    update: commerceCreateDenied,
    delete: commerceDeleteDenied,
  },
  timestamps: true,
  graphQL: { disableQueries: true, disableMutations: true },
  indexes: [{ fields: ['order'], unique: true }],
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
      index: true,
    },
    {
      name: 'enforceStudentOnce',
      type: 'checkbox',
      defaultValue: true,
      admin: { readOnly: true },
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
