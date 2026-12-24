import type { CollectionConfig } from 'payload'

import { commerceCreateDenied, commerceDeleteDenied, paymentsRead, ordersUpdateStaffOnly } from '../access/commerce'
import { protectPromoCodeIntegrity } from '../hooks/promo-codes'

export const PromoCodes: CollectionConfig = {
  slug: 'promo-codes',
  labels: { singular: 'Promo code', plural: 'Promo codes' },
  admin: {
    group: 'COMMERCE',
    useAsTitle: 'code',
    defaultColumns: [
      'code',
      'courseSlug',
      'discountKind',
      'percentOff',
      'fixedFinalPriceMinor',
      'fixedFinalCurrency',
      'enabled',
      'maxTotalRedemptions',
    ],
    description:
      'Checkout promo codes. 100% codes settle internally without Hyp; partial percent and fixed-final codes charge via Hyp.',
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
      name: 'discountKind',
      type: 'select',
      required: true,
      defaultValue: 'percent_off',
      options: [
        { label: 'Percent off', value: 'percent_off' },
        { label: 'Fixed final price', value: 'fixed_final_price' },
      ],
      admin: { readOnly: true },
    },
    {
      name: 'percentOff',
      type: 'number',
      min: 1,
      max: 100,
      admin: {
        readOnly: true,
        condition: (data) => data?.discountKind === 'percent_off',
      },
    },
    {
      name: 'fixedFinalPriceMinor',
      type: 'number',
      min: 1,
      admin: {
        description: 'Final charge in minor units (e.g. 500 = ₪5). Staff may adjust for fixed-final promos.',
        condition: (data) => data?.discountKind === 'fixed_final_price',
      },
    },
    {
      name: 'fixedFinalCurrency',
      type: 'select',
      options: [
        { label: 'ILS', value: 'ILS' },
        { label: 'USD', value: 'USD' },
      ],
      admin: {
        readOnly: true,
        condition: (data) => data?.discountKind === 'fixed_final_price',
      },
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
      name: 'repeatablePerStudent',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        readOnly: true,
        description: 'When true, student may redeem multiple times (still one redemption row per order).',
      },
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