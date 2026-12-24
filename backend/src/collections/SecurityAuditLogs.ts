import type { CollectionConfig } from 'payload'

import { auditCreate, auditDelete, auditRead, auditUpdate } from '../access/security-audit'

export const SecurityAuditLogs: CollectionConfig = {
  slug: 'security-audit-logs',
  labels: {
    singular: 'Security audit log',
    plural: 'Security audit logs',
  },
  admin: {
    group: 'SYSTEM',
    useAsTitle: 'event',
    defaultColumns: ['event', 'actorType', 'actorId', 'createdAt'],
    description: 'Immutable security and administration events.',
  },
  access: {
    read: auditRead,
    create: auditCreate,
    update: auditUpdate,
    delete: auditDelete,
  },
  timestamps: true,
  fields: [
    {
      name: 'event',
      type: 'text',
      required: true,
      index: true,
    },
    {
      name: 'actorType',
      type: 'select',
      options: [
        { label: 'System', value: 'system' },
        { label: 'Administrator', value: 'admin' },
        { label: 'Student', value: 'student' },
      ],
    },
    {
      name: 'actorId',
      type: 'text',
    },
    {
      name: 'subjectType',
      type: 'select',
      options: [
        { label: 'Administrator', value: 'user' },
        { label: 'Student', value: 'student' },
        { label: 'Course', value: 'course' },
        { label: 'Lesson', value: 'lesson' },
        { label: 'Enrollment', value: 'enrollment' },
        { label: 'Order', value: 'order' },
        { label: 'Payment', value: 'payment' },
        { label: 'Gift voucher', value: 'gift_voucher' },
        { label: 'Gift product', value: 'gift_product' },
        { label: 'Private lesson request', value: 'private_lesson_request' },
        { label: 'Registration request', value: 'registration_request' },
      ],
    },
    {
      name: 'subjectId',
      type: 'text',
    },
    {
      name: 'metadata',
      type: 'json',
    },
  ],
}