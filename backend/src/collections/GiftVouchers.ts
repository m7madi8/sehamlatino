import type { CollectionConfig } from 'payload'

import {
  giftVouchersCreateStaff,
  giftVouchersDelete,
  giftVouchersRead,
  giftVouchersUpdateStaff,
} from '../access/gifts'
import {
  GIFT_COORDINATION_STATUSES,
  GIFT_FULFILLMENT_MODES,
  GIFT_VOUCHER_STATUSES,
} from '@/lib/gift-constants'
import { auditGiftVoucherStaffChange } from '@/hooks/gift-audit'

export const GiftVouchers: CollectionConfig = {
  slug: 'gift-vouchers',
  labels: { singular: 'Gift voucher', plural: 'Gift vouchers' },
  admin: {
    group: 'COMMERCE',
    useAsTitle: 'codeSuffix',
    defaultColumns: ['codeSuffix', 'status', 'giftProduct', 'recipientEmail', 'issuedAt', 'expiresAt'],
    description: 'Issued gifts — redemption secrets are hashed; never expose raw codes in lists.',
  },
  access: {
    create: giftVouchersCreateStaff,
    read: giftVouchersRead,
    update: giftVouchersUpdateStaff,
    delete: giftVouchersDelete,
  },
  timestamps: true,
  graphQL: { disableMutations: true },
  hooks: {
    afterChange: [auditGiftVoucherStaffChange],
  },
  indexes: [
    { fields: ['codeHash'], unique: true },
    { fields: ['status', 'expiresAt'] },
  ],
  fields: [
    {
      name: 'giftProduct',
      type: 'relationship',
      relationTo: 'gift-products',
      required: true,
      index: true,
    },
    {
      name: 'relatedOrder',
      type: 'relationship',
      relationTo: 'orders',
      index: true,
    },
    {
      name: 'purchaser',
      type: 'relationship',
      relationTo: 'students',
      index: true,
    },
    { name: 'recipientName', type: 'text' },
    { name: 'recipientEmail', type: 'email', index: true },
    {
      name: 'giftMessage',
      type: 'textarea',
      maxLength: 500,
    },
    {
      name: 'codeHash',
      type: 'text',
      required: true,
      admin: { readOnly: true },
    },
    {
      name: 'codeSuffix',
      type: 'text',
      required: true,
      admin: { description: 'Last segment for staff lookup — not sufficient to redeem.' },
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'pending_payment',
      options: GIFT_VOUCHER_STATUSES.map((v) => ({ label: v, value: v })),
      index: true,
    },
    { name: 'issuedAt', type: 'date', index: true },
    { name: 'expiresAt', type: 'date', index: true },
    { name: 'redeemedAt', type: 'date' },
    {
      name: 'redeemedBy',
      type: 'relationship',
      relationTo: 'students',
      index: true,
    },
    {
      name: 'fulfillmentMode',
      type: 'select',
      required: true,
      options: GIFT_FULFILLMENT_MODES.map((v) => ({ label: v, value: v })),
    },
    { name: 'fulfilledAt', type: 'date' },
    { name: 'revokedAt', type: 'date' },
    { name: 'revocationReason', type: 'text' },
    {
      name: 'schedulingNotes',
      type: 'textarea',
      admin: { description: 'Staff coordination notes for manual fulfillment.' },
    },
    {
      name: 'coordinationStatus',
      type: 'select',
      defaultValue: 'pending',
      options: GIFT_COORDINATION_STATUSES.map((v) => ({ label: v, value: v })),
      admin: { description: 'Manual service coordination — not used for digital course gifts.' },
    },
    {
      name: 'serviceScheduledAt',
      type: 'date',
      admin: { date: { pickerAppearance: 'dayAndTime' } },
    },
    {
      name: 'fulfillmentEnrollment',
      type: 'relationship',
      relationTo: 'enrollments',
      admin: { readOnly: true, description: 'Enrollment created by digital gift redemption.' },
    },
    {
      name: 'commercialSnapshot',
      type: 'json',
      admin: { readOnly: true },
    },
  ],
}