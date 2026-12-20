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
  GIFT_WHATSAPP_STATUSES,
} from '@/lib/gift-constants'
import { auditGiftVoucherStaffChange } from '@/hooks/gift-audit'

export const GiftVouchers: CollectionConfig = {
  slug: 'gift-vouchers',
  labels: { singular: 'Gift voucher', plural: 'Gift vouchers' },
  admin: {
    group: 'COMMERCE',
    useAsTitle: 'codeSuffix',
    defaultColumns: [
      'giftReference',
      'status',
      'giftProduct',
      'recipientName',
      'recipientWhatsappE164',
      'whatsappStatus',
      'giftOpenedAt',
      'couponRevealedAt',
      'redeemedAt',
      'expiresAt',
    ],
    listSearchableFields: ['giftReference', 'codeSuffix', 'recipientEmail', 'senderEmail'],
    description:
      'Issued gifts — redemption codes are hashed (and encrypted server-side for the recipient reveal); never exposed in lists.',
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

    // ── Gift delivery pipeline (paid gift → landing page → reveal → redeem) ──────────────
    {
      name: 'giftReference',
      type: 'text',
      unique: true,
      index: true,
      admin: { readOnly: true, description: 'Customer/staff reference (GF-…). Not a secret.' },
    },
    { name: 'senderName', type: 'text', admin: { readOnly: true } },
    { name: 'senderEmail', type: 'email', admin: { readOnly: true } },
    {
      name: 'senderPhoneE164',
      type: 'text',
      admin: { readOnly: true, description: 'Sender phone supplied on the gift form (E.164).' },
    },
    {
      name: 'deliveryChannel',
      type: 'select',
      options: [
        { label: 'Email', value: 'email' },
        { label: 'WhatsApp', value: 'whatsapp' },
      ],
      admin: {
        readOnly: true,
        description: 'Exclusive recipient channel. Empty on gifts issued before channel selection.',
      },
    },
    {
      name: 'recipientWhatsappE164',
      type: 'text',
      index: true,
      admin: { readOnly: true, description: 'Recipient WhatsApp number (E.164-style, e.g. +972501234567).' },
    },
    {
      name: 'giftTokenHash',
      type: 'text',
      unique: true,
      index: true,
      admin: { hidden: true, readOnly: true },
      access: { read: () => false, create: () => false, update: () => false },
    },
    {
      name: 'giftTokenCipher',
      type: 'text',
      admin: { hidden: true, readOnly: true },
      access: { read: () => false, create: () => false, update: () => false },
    },
    {
      name: 'codeCipher',
      type: 'text',
      admin: { hidden: true, readOnly: true, description: 'AES-256-GCM envelope of the redemption code.' },
      access: { read: () => false, create: () => false, update: () => false },
    },
    {
      name: 'giftPageOpenedAt',
      type: 'date',
      admin: { readOnly: true, description: 'Recipient first loaded the gift landing page.' },
    },
    {
      name: 'giftOpenedAt',
      type: 'date',
      admin: { readOnly: true, description: 'Recipient opened (unwrapped) the gift.' },
    },
    {
      name: 'couponRevealedAt',
      type: 'date',
      admin: { readOnly: true, description: 'Recipient revealed the redemption code.' },
    },
    {
      name: 'whatsappStatus',
      type: 'select',
      defaultValue: 'pending',
      options: GIFT_WHATSAPP_STATUSES.map((v) => ({ label: v, value: v })),
      index: true,
    },
    { name: 'whatsappMessageId', type: 'text', admin: { readOnly: true } },
    { name: 'whatsappSentAt', type: 'date', admin: { readOnly: true } },
    {
      name: 'whatsappError',
      type: 'text',
      admin: { readOnly: true, description: 'Sanitised provider failure reason (no secrets).' },
    },
    {
      name: 'whatsappAttemptCount',
      type: 'number',
      defaultValue: 0,
      admin: { readOnly: true, description: 'Failed WhatsApp send attempts. A sent gift is not incremented.' },
    },
    {
      name: 'whatsappNextAttemptAt',
      type: 'date',
      admin: { readOnly: true, description: 'When the notification worker may retry a failed WhatsApp send.' },
    },
    {
      name: 'whatsappIdempotencyKey',
      type: 'text',
      unique: true,
      index: true,
      admin: { readOnly: true, description: 'Stable per voucher. Prevents a second send after success.' },
    },
    {
      name: 'journeyNote',
      type: 'textarea',
      admin: { description: 'Optional staff note about delivery / recipient support.' },
    },
  ],
}