import type { CollectionConfig } from 'payload'

import { notificationOutboxStaff } from '../access/gifts'
import { NOTIFICATION_STATUSES, NOTIFICATION_TYPES } from '@/lib/gift-constants'

export const NotificationOutbox: CollectionConfig = {
  slug: 'notification-outbox',
  labels: { singular: 'Notification', plural: 'Notifications' },
  admin: {
    group: 'SYSTEM',
    useAsTitle: 'eventReference',
    defaultColumns: ['eventReference', 'notificationType', 'status', 'recipient', 'sentAt', 'updatedAt'],
    description: 'Transactional email outbox — durable delivery state.',
  },
  access: {
    create: notificationOutboxStaff,
    read: notificationOutboxStaff,
    update: notificationOutboxStaff,
    delete: () => false,
  },
  timestamps: true,
  indexes: [{ fields: ['eventReference'], unique: true }],
  fields: [
    { name: 'eventReference', type: 'text', required: true, index: true },
    {
      name: 'notificationType',
      type: 'select',
      required: true,
      options: NOTIFICATION_TYPES.map((v) => ({ label: v, value: v })),
      index: true,
    },
    { name: 'recipient', type: 'email', required: true, index: true },
    {
      name: 'locale',
      type: 'select',
      required: true,
      defaultValue: 'ar',
      options: [
        { label: 'Arabic', value: 'ar' },
        { label: 'English', value: 'en' },
      ],
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'queued',
      options: NOTIFICATION_STATUSES.map((v) => ({ label: v, value: v })),
      index: true,
    },
    { name: 'attemptCount', type: 'number', defaultValue: 0, min: 0 },
    { name: 'nextAttemptAt', type: 'date' },
    { name: 'providerReference', type: 'text' },
    { name: 'sentAt', type: 'date' },
    { name: 'failureReason', type: 'text' },
    {
      name: 'payloadSummary',
      type: 'json',
      admin: { description: 'Non-sensitive template context only — no secrets.' },
    },
  ],
}