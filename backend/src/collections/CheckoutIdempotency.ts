import type { CollectionConfig } from 'payload'

import { commerceCreateDenied, commerceDeleteDenied, idempotencyRead } from '../access/commerce'

export const CheckoutIdempotency: CollectionConfig = {
  slug: 'checkout-idempotency',
  labels: { singular: 'Checkout idempotency', plural: 'Checkout idempotency' },
  admin: {
    group: 'COMMERCE',
    hidden: true,
  },
  access: {
    create: commerceCreateDenied,
    read: idempotencyRead,
    update: commerceCreateDenied,
    delete: commerceDeleteDenied,
  },
  timestamps: true,
  graphQL: {
    disableQueries: true,
    disableMutations: true,
  },
  fields: [
    {
      name: 'student',
      type: 'relationship',
      relationTo: 'students',
      required: false,
      index: true,
    },
    {
      name: 'guestKey',
      type: 'text',
      index: true,
      admin: {
        description: 'Hashed sender identity for gift checkouts placed without a student session.',
      },
    },
    {
      name: 'idempotencyKey',
      type: 'text',
      required: true,
      index: true,
    },
    {
      name: 'requestFingerprint',
      type: 'text',
      required: true,
    },
    {
      name: 'order',
      type: 'relationship',
      relationTo: 'orders',
      required: true,
      unique: true,
    },
  ],
}