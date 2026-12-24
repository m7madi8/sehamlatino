import type { CollectionConfig } from 'payload'

import {
  commerceCreateDenied,
  commerceDeleteDenied,
  ordersRead,
  ordersUpdateStaffOnly,
} from '../access/commerce'
import { assignOrderReference, protectOrderFinancialIntegrity } from '../hooks/orders'
import { DISPLAY_CURRENCIES } from '@/lib/catalog-currency'
import { ORDER_PRODUCT_TYPES, ORDER_STATUSES, FULFILLMENT_STATUSES, PAYMENT_STATUSES } from '@/lib/commerce-constants'
import { ACCESS_DURATION_KINDS } from '@/lib/catalog-access-duration'

export const Orders: CollectionConfig = {
  slug: 'orders',
  labels: { singular: 'Order', plural: 'Orders' },
  admin: {
    group: 'COMMERCE',
    useAsTitle: 'orderReference',
    defaultColumns: [
      'orderReference',
      'student',
      'currency',
      'totalMinor',
      'orderStatus',
      'paymentStatus',
      'fulfillmentStatus',
      'createdAt',
    ],
    listSearchableFields: ['orderReference'],
    description: 'Immutable commercial orders — financial snapshots are preserved at purchase time.',
  },
  access: {
    create: commerceCreateDenied,
    read: ordersRead,
    update: ordersUpdateStaffOnly,
    delete: commerceDeleteDenied,
  },
  timestamps: true,
  hooks: {
    beforeChange: [assignOrderReference, protectOrderFinancialIntegrity],
  },
  graphQL: {
    disableMutations: true,
  },
  fields: [
    {
      name: 'orderReference',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: { readOnly: true },
    },
    {
      name: 'student',
      type: 'relationship',
      relationTo: 'students',
      required: false,
      index: true,
      admin: {
        description: 'Required for course purchases. Gift orders may be placed without an account.',
      },
    },
    {
      name: 'registrationRequest',
      type: 'relationship',
      relationTo: 'registration-requests',
      index: true,
      admin: {
        readOnly: true,
        description: 'Set when checkout is issued after staff approval of a registration request.',
      },
    },
    {
      name: 'orderStatus',
      type: 'select',
      required: true,
      defaultValue: 'pending',
      index: true,
      options: ORDER_STATUSES.map((v) => ({ label: v, value: v })),
    },
    {
      name: 'paymentStatus',
      type: 'select',
      required: true,
      defaultValue: 'unpaid',
      index: true,
      admin: { readOnly: true },
      options: PAYMENT_STATUSES.map((v) => ({ label: v, value: v })),
    },
    {
      name: 'fulfillmentStatus',
      type: 'select',
      required: true,
      defaultValue: 'unfulfilled',
      index: true,
      admin: { readOnly: true },
      options: FULFILLMENT_STATUSES.map((v) => ({ label: v, value: v })),
    },
    {
      name: 'currency',
      type: 'select',
      required: true,
      options: DISPLAY_CURRENCIES.map((c) => ({ label: c, value: c })),
    },
    { name: 'subtotalMinor', type: 'number', required: true, min: 0 },
    { name: 'discountMinor', type: 'number', required: true, defaultValue: 0, min: 0 },
    { name: 'taxMinor', type: 'number', required: true, defaultValue: 0, min: 0 },
    { name: 'totalMinor', type: 'number', required: true, min: 0 },
    {
      name: 'pricingSnapshot',
      type: 'json',
      admin: { readOnly: true },
    },
    {
      name: 'customerSnapshot',
      type: 'json',
      admin: { readOnly: true },
    },
    {
      name: 'items',
      type: 'array',
      required: true,
      minRows: 1,
      admin: { readOnly: true },
      fields: [
        {
          name: 'course',
          type: 'relationship',
          relationTo: 'courses',
        },
        {
          name: 'giftProduct',
          type: 'relationship',
          relationTo: 'gift-products',
        },
        {
          name: 'productType',
          type: 'select',
          required: true,
          options: ORDER_PRODUCT_TYPES.map((v) => ({ label: v, value: v })),
        },
        { name: 'titleSnapshot', type: 'text', required: true },
        { name: 'slugSnapshot', type: 'text', required: true },
        { name: 'quantity', type: 'number', required: true, defaultValue: 1, min: 1 },
        { name: 'unitPriceMinor', type: 'number', required: true, min: 0 },
        {
          name: 'currency',
          type: 'select',
          required: true,
          options: DISPLAY_CURRENCIES.map((c) => ({ label: c, value: c })),
        },
        { name: 'lineTotalMinor', type: 'number', required: true, min: 0 },
        {
          name: 'accessPolicySnapshot',
          type: 'group',
          fields: [
            { name: 'kind', type: 'select', options: ACCESS_DURATION_KINDS.map((k) => ({ label: k, value: k })) },
            { name: 'value', type: 'number' },
            { name: 'courseId', type: 'number' },
            { name: 'courseSlug', type: 'text' },
            { name: 'snapshottedAt', type: 'date' },
          ],
        },
      ],
    },
    {
      name: 'paidAt',
      type: 'date',
      admin: { readOnly: true },
    },
    {
      name: 'cancelledAt',
      type: 'date',
      admin: { readOnly: true },
    },
    {
      name: 'fulfilledAt',
      type: 'date',
      admin: { readOnly: true },
    },
    {
      name: 'expiresAt',
      type: 'date',
      admin: { description: 'Pending checkout expiry (local policy).' },
    },
  ],
}