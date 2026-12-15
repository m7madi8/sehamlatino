import type { CollectionConfig } from 'payload'

import {
  commerceCreateDenied,
  commerceDeleteDenied,
  commerceInvoicesRead,
  ordersUpdateStaffOnly,
} from '../access/commerce'
import { DISPLAY_CURRENCIES } from '@/lib/catalog-currency'
import { assertAmountMinorInteger } from '@/hooks/money-minor'
import { protectCommerceInvoiceIntegrity } from '@/hooks/commerce-invoices'

export const CommerceInvoices: CollectionConfig = {
  slug: 'commerce-invoices',
  labels: { singular: 'Invoice', plural: 'Invoices' },
  admin: {
    group: 'COMMERCE',
    useAsTitle: 'invoiceNumber',
    defaultColumns: ['invoiceNumber', 'order', 'amountMinor', 'currency', 'issuedAt'],
  },
  access: {
    create: commerceCreateDenied,
    read: commerceInvoicesRead,
    update: ordersUpdateStaffOnly,
    delete: commerceDeleteDenied,
  },
  timestamps: true,
  hooks: {
    beforeChange: [assertAmountMinorInteger, protectCommerceInvoiceIntegrity],
  },
  graphQL: {
    disableMutations: true,
  },
  fields: [
    {
      name: 'invoiceNumber',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: { readOnly: true },
    },
    {
      name: 'order',
      type: 'relationship',
      relationTo: 'orders',
      required: true,
      unique: true,
      index: true,
      admin: { readOnly: true },
    },
    {
      name: 'accessToken',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: { readOnly: true, hidden: true },
    },
    { name: 'customerEmail', type: 'email', admin: { readOnly: true } },
    { name: 'customerName', type: 'text', admin: { readOnly: true } },
    { name: 'amountMinor', type: 'number', required: true, min: 0, admin: { readOnly: true } },
    {
      name: 'currency',
      type: 'select',
      required: true,
      options: DISPLAY_CURRENCIES.map((c) => ({ label: c, value: c })),
      admin: { readOnly: true },
    },
    {
      name: 'issuedAt',
      type: 'date',
      required: true,
      admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } },
    },
  ],
}