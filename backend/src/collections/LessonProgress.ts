import type { CollectionConfig } from 'payload'

import {
  lessonProgressCreate,
  lessonProgressDelete,
  lessonProgressRead,
  lessonProgressUpdate,
} from '../access/lesson-progress'
import { PROGRESS_COMPLETION_STATUSES } from '@/lib/learning-progress-policy'

export const LessonProgress: CollectionConfig = {
  slug: 'lesson-progress',
  labels: { singular: 'Lesson progress', plural: 'Lesson progress' },
  admin: {
    group: 'ACADEMY',
    useAsTitle: 'id',
    defaultColumns: ['student', 'lesson', 'completionStatus', 'lastWatchedAt', 'updatedAt'],
    description:
      'Authoritative per-student lesson playback progress. Students mutate via Academy API only.',
  },
  access: {
    create: lessonProgressCreate,
    read: lessonProgressRead,
    update: lessonProgressUpdate,
    delete: lessonProgressDelete,
  },
  timestamps: true,
  graphQL: {
    disableMutations: true,
  },
  indexes: [
    {
      fields: ['student', 'lesson'],
      unique: true,
    },
    {
      fields: ['student', 'course'],
    },
    {
      fields: ['course', 'completionStatus'],
    },
    {
      fields: ['lastWatchedAt'],
    },
  ],
  fields: [
    {
      name: 'student',
      type: 'relationship',
      relationTo: 'students',
      required: true,
      index: true,
    },
    {
      name: 'course',
      type: 'relationship',
      relationTo: 'courses',
      required: true,
      index: true,
    },
    {
      name: 'lesson',
      type: 'relationship',
      relationTo: 'lessons',
      required: true,
      index: true,
    },
    {
      name: 'videoRevision',
      type: 'text',
      required: true,
      admin: {
        description:
          'Stable Bunny video reference (bunnyVideoId). When it changes, resume position resets but completion history is preserved.',
      },
    },
    {
      name: 'lastPositionSeconds',
      type: 'number',
      required: true,
      defaultValue: 0,
      min: 0,
    },
    {
      name: 'furthestPositionSeconds',
      type: 'number',
      required: true,
      defaultValue: 0,
      min: 0,
    },
    {
      name: 'watchedSeconds',
      type: 'number',
      required: true,
      defaultValue: 0,
      min: 0,
      admin: { description: 'Best-effort observed playback time (capped, not attendance-certified).' },
    },
    {
      name: 'completionStatus',
      type: 'select',
      required: true,
      defaultValue: 'not_started',
      options: PROGRESS_COMPLETION_STATUSES.map((value) => ({
        label: value.replace(/_/g, ' '),
        value,
      })),
      index: true,
    },
    {
      name: 'completedAt',
      type: 'date',
      admin: { description: 'Set when completionStatus becomes completed.' },
    },
    {
      name: 'firstStartedAt',
      type: 'date',
    },
    {
      name: 'lastWatchedAt',
      type: 'date',
      index: true,
    },
  ],
}