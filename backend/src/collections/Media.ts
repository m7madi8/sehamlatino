import type { CollectionConfig } from 'payload'

import { guardMediaUpload } from '../hooks/media-upload-guard'
import { mediaCreate, mediaDelete, mediaRead, mediaUpdate } from '../access/media'

export const Media: CollectionConfig = {
  slug: 'media',
  admin: {
    description:
      'Public marketing and admin assets only. Recorded lesson video is hosted on Bunny Stream — do not upload paid lesson footage here.',
  },
  access: {
    read: mediaRead,
    create: mediaCreate,
    update: mediaUpdate,
    delete: mediaDelete,
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      required: true,
    },
    {
      name: 'usage',
      type: 'select',
      defaultValue: 'marketing',
      options: [
        { label: 'Marketing / public site', value: 'marketing' },
        { label: 'Course cover', value: 'course-cover' },
        { label: 'Admin / internal', value: 'internal' },
      ],
      admin: {
        description: 'Helps operators avoid mixing public assets with future private content.',
      },
    },
  ],
  hooks: {
    beforeValidate: [guardMediaUpload],
  },
  upload: {
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'],
    staticDir: 'media',
  },
}