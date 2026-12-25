import type { CollectionConfig } from 'payload'

import { privateLessonsNoPublicCreate, privateLessonsStaffOnly } from '../access/private-lessons'
import { isPrivilegedStaff } from '@/auth/access-helpers'
import { AUDIENCE_ELIGIBILITY_VALUES, APPLICANT_GENDER_VALUES } from '@/lib/audience-eligibility'
import { DISPLAY_CURRENCIES } from '@/lib/catalog-currency'
import { ORDERS_COLLECTION } from '@/lib/constants'
import {
  REGISTRATION_REQUEST_STATUSES,
  REGISTRATION_SERVICE_KINDS,
  REGISTRATION_WHATSAPP_STATUSES,
} from '@/lib/registration-constants'
import {
  validateRegistrationRequestChange,
  validateRegistrationRequestDelete,
} from '@/hooks/registration-requests'

export const RegistrationRequests: CollectionConfig = {
  slug: 'registration-requests',
  labels: { singular: 'Registration request', plural: 'Registration requests' },
  admin: {
    group: 'COMMERCE',
    useAsTitle: 'requestReference',
    defaultColumns: ['requestReference', 'status', 'fullName', 'serviceKind', 'createdAt'],
    description: 'Unified service registrations — approval before payment.',
  },
  access: {
    create: privateLessonsNoPublicCreate,
    read: privateLessonsStaffOnly,
    update: privateLessonsStaffOnly,
    delete: ({ req }) => isPrivilegedStaff(req),
  },
  graphQL: { disableMutations: true },
  timestamps: true,
  hooks: {
    beforeChange: [validateRegistrationRequestChange],
    beforeDelete: [validateRegistrationRequestDelete],
  },
  indexes: [
    { fields: ['requestReference'], unique: true },
    { fields: ['idempotencyKey'], unique: true },
    { fields: ['email'] },
    { fields: ['whatsappE164'] },
    { fields: ['status'] },
    { fields: ['serviceKind'] },
  ],
  fields: [
    {
      name: 'requestReference',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: { readOnly: true },
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'new',
      options: REGISTRATION_REQUEST_STATUSES.map((v) => ({ label: v, value: v })),
      index: true,
    },
    {
      name: 'serviceKind',
      type: 'select',
      required: true,
      options: REGISTRATION_SERVICE_KINDS.map((v) => ({ label: v, value: v })),
      index: true,
    },
    {
      name: 'course',
      type: 'relationship',
      relationTo: 'courses',
    },
    {
      name: 'privateLessonOffering',
      type: 'relationship',
      relationTo: 'private-lesson-offerings',
    },
    {
      name: 'studioOffering',
      type: 'relationship',
      relationTo: 'service-offerings',
    },
    {
      name: 'serviceSnapshot',
      type: 'json',
      admin: { readOnly: true },
    },
    {
      name: 'fullName',
      type: 'text',
      required: true,
    },
    {
      name: 'email',
      type: 'email',
      required: true,
      index: true,
    },
    {
      name: 'whatsappCountryCode',
      type: 'text',
      required: true,
    },
    {
      name: 'whatsappNationalNumber',
      type: 'text',
      required: true,
    },
    {
      name: 'whatsappE164',
      type: 'text',
      required: true,
      index: true,
      admin: { readOnly: true },
    },
    {
      name: 'location',
      type: 'text',
      required: true,
    },
    {
      name: 'gender',
      type: 'select',
      required: true,
      options: APPLICANT_GENDER_VALUES.map((v) => ({ label: v, value: v })),
    },
    {
      name: 'customerNotes',
      type: 'textarea',
      maxLength: 4000,
    },
    {
      name: 'promoCode',
      type: 'text',
      maxLength: 64,
      admin: {
        readOnly: true,
        description: 'Optional checkout promo — validated server-side when payment link is issued.',
      },
    },
    {
      name: 'preferredLocale',
      type: 'select',
      required: true,
      defaultValue: 'ar',
      options: [
        { label: 'Arabic', value: 'ar' },
        { label: 'English', value: 'en' },
      ],
    },
    {
      name: 'audienceEligibilityAtSubmit',
      type: 'select',
      options: AUDIENCE_ELIGIBILITY_VALUES.map((v) => ({ label: v, value: v })),
      admin: { readOnly: true },
    },
    {
      name: 'linkedStudent',
      type: 'relationship',
      relationTo: 'students',
    },
    {
      name: 'linkedOrder',
      type: 'relationship',
      relationTo: ORDERS_COLLECTION,
      admin: { readOnly: true },
    },
    {
      name: 'internalNotes',
      type: 'textarea',
      maxLength: 8000,
      access: {
        read: ({ req }) => isPrivilegedStaff(req),
        update: ({ req }) => isPrivilegedStaff(req),
      },
    },
    {
      name: 'customerRejectionReason',
      type: 'textarea',
      maxLength: 2000,
      access: {
        read: ({ req }) => isPrivilegedStaff(req),
        update: ({ req }) => isPrivilegedStaff(req),
      },
    },
    {
      name: 'approvalSnapshot',
      type: 'group',
      admin: { readOnly: true },
      fields: [
        { name: 'finalPriceMinor', type: 'number', min: 1 },
        {
          name: 'currency',
          type: 'select',
          options: DISPLAY_CURRENCIES.map((c) => ({ label: c, value: c })),
        },
        { name: 'agreementDetails', type: 'textarea', maxLength: 4000 },
        { name: 'approvedAt', type: 'date' },
        { name: 'approvedBy', type: 'relationship', relationTo: 'users' },
      ],
    },
    {
      name: 'paymentLinkUrl',
      type: 'text',
      admin: { readOnly: true },
    },
    { name: 'paymentLinkTokenHash', type: 'text', admin: { readOnly: true } },
    { name: 'paymentLinkPayment', type: 'relationship', relationTo: 'payments', admin: { readOnly: true } },
    {
      name: 'whatsappStatus',
      type: 'select',
      defaultValue: 'not_sent',
      options: REGISTRATION_WHATSAPP_STATUSES.map((v) => ({ label: v, value: v })),
    },
    {
      name: 'whatsappIdempotencyKey',
      type: 'text',
      unique: true,
      index: true,
    },
    {
      name: 'whatsappAttempts',
      type: 'number',
      defaultValue: 0,
    },
    {
      name: 'whatsappLastError',
      type: 'text',
      admin: { readOnly: true, description: 'Last WhatsApp API failure reason (staff-visible).' },
    },
    {
      name: 'whatsappPaidStatus',
      type: 'select',
      defaultValue: 'not_sent',
      options: REGISTRATION_WHATSAPP_STATUSES.map((v) => ({ label: v, value: v })),
      admin: { description: 'Payment confirmation template after Hyp VERIFY.' },
    },
    {
      name: 'whatsappPaidIdempotencyKey',
      type: 'text',
      unique: true,
      index: true,
    },
    {
      name: 'statusHistory',
      type: 'array',
      admin: { readOnly: true },
      fields: [
        { name: 'fromStatus', type: 'text' },
        { name: 'toStatus', type: 'text', required: true },
        { name: 'changedAt', type: 'date', required: true },
        { name: 'actorId', type: 'number' },
        { name: 'note', type: 'text' },
      ],
    },
    {
      name: 'idempotencyKey',
      type: 'text',
      unique: true,
      index: true,
      admin: { readOnly: true },
    },
  ],
}
