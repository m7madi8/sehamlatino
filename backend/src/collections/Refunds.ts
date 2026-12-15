import type { CollectionConfig } from 'payload'

import { commerceCreateDenied, commerceDeleteDenied, refundsRead, ordersUpdateStaffOnly } from '../access/commerce'
import { DISPLAY_CURRENCIES } from '@/lib/catalog-currency'
import { REFUND_STATUSES } from '@/lib/commerce-constants'
import { assertAmountMinorInteger } from '@/hooks/money-minor'
import { protectRefundIntegrity } from '@/hooks/refunds'

export const Refunds: CollectionConfig = {
  slug: 'refunds',
  labels: { singular: 'Refund', plural: 'Refunds' },
  admin: {
    group: 'COMMERCE',
    useAsTitle: 'id',
    defaultColumns: ['order', 'amountMinor', 'currency', 'status', 'createdAt'],
  },
  access: {
    create: commerceCreateDenied,
    read: refundsRead,
    update: ordersUpdateStaffOnly,
    delete: commerceDeleteDenied,
  },
  timestamps: true,
  hooks: {
    beforeChange: [assertAmountMinorInteger, protectRefundIntegrity],
  },
  graphQL: {
    disableMutations: true,
  },
  fields: [
    {
      name: 'order',
      type: 'relationship',
      relationTo: 'orders',
      required: true,
      index: true,
    },
    {
      name: 'payment',
      type: 'relationship',
      relationTo: 'payments',
      index: true,
    },
    { name: 'amountMinor', type: 'number', required: true, min: 0 },
    {
      name: 'currency',
      type: 'select',
      required: true,
      options: DISPLAY_CURRENCIES.map((c) => ({ label: c, value: c })),
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'requested',
      options: REFUND_STATUSES.map((v) => ({ label: v, value: v })),
    },
    { name: 'reason', type: 'textarea' },
    {
      name: 'requestedBy',
      type: 'relationship',
      relationTo: 'users',
      admin: { readOnly: true },
    },
    {
      name: 'approvedBy',
      type: 'relationship',
      relationTo: 'users',
      admin: { readOnly: true },
    },
    {
      name: 'providerRefundReference',
      type: 'text',
      admin: { readOnly: true },
    },
    {
      name: 'completedAt',
      type: 'date',
      admin: { readOnly: true },
    },
  ],
}