import type { CollectionConfig } from 'payload'

import {
  commerceCreateDenied,
  commerceDeleteDenied,
  paymentsRead,
  ordersUpdateStaffOnly,
} from '../access/commerce'
import { DISPLAY_CURRENCIES } from '@/lib/catalog-currency'
import { PAYMENT_RECORD_STATUSES, PAYMENT_VERIFICATION_STATUSES } from '@/lib/commerce-constants'
import { assertAmountMinorInteger } from '@/hooks/money-minor'
import { protectPaymentIntegrity } from '@/hooks/payments'

export const Payments: CollectionConfig = {
  slug: 'payments',
  labels: { singular: 'Payment', plural: 'Payments' },
  admin: {
    group: 'COMMERCE',
    useAsTitle: 'id',
    defaultColumns: ['order', 'provider', 'amountMinor', 'currency', 'status', 'verificationStatus', 'createdAt'],
  },
  access: {
    create: commerceCreateDenied,
    read: paymentsRead,
    /** Updates run through settlement services (overrideAccess + commerceSystem); hook enforces field-level rules. */
    update: ordersUpdateStaffOnly,
    delete: commerceDeleteDenied,
  },
  timestamps: true,
  hooks: {
    beforeChange: [assertAmountMinorInteger, protectPaymentIntegrity],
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
      name: 'provider',
      type: 'text',
      required: true,
      defaultValue: 'unconfigured',
    },
    {
      name: 'providerTransactionReference',
      type: 'text',
      index: true,
      unique: true,
      admin: { readOnly: true },
    },
    {
      name: 'providerSessionReference',
      type: 'text',
      index: true,
      admin: { readOnly: true },
    },
    {
      name: 'currency',
      type: 'select',
      required: true,
      options: DISPLAY_CURRENCIES.map((c) => ({ label: c, value: c })),
    },
    { name: 'amountMinor', type: 'number', required: true, min: 0 },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'initiated',
      options: PAYMENT_RECORD_STATUSES.map((v) => ({ label: v, value: v })),
      admin: { readOnly: true },
    },
    {
      name: 'verificationStatus',
      type: 'select',
      required: true,
      defaultValue: 'unverified',
      options: PAYMENT_VERIFICATION_STATUSES.map((v) => ({ label: v, value: v })),
      admin: { readOnly: true },
    },
    {
      name: 'verifiedAt',
      type: 'date',
      admin: { readOnly: true },
    },
  ],
}