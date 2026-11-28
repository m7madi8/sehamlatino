import type { GlobalConfig } from 'payload'

import { academySettingsRead, academySettingsUpdate } from '../access/catalog'
import { DISPLAY_CURRENCIES } from '@/lib/catalog-currency'

export const AcademySettings: GlobalConfig = {
  slug: 'academy-settings',
  label: 'Academy settings',
  admin: {
    group: 'ACADEMY',
    description: 'Public academy configuration — never store API secrets here.',
  },
  access: {
    read: academySettingsRead,
    update: academySettingsUpdate,
  },
  fields: [
    {
      name: 'academyName',
      type: 'text',
      required: true,
      defaultValue: 'Seham Latino',
    },
    {
      name: 'defaultLocale',
      type: 'select',
      defaultValue: 'ar',
      options: [
        { label: 'Arabic', value: 'ar' },
        { label: 'English', value: 'en' },
      ],
    },
    {
      name: 'supportedDisplayCurrencies',
      type: 'select',
      hasMany: true,
      defaultValue: ['ILS', 'USD', 'EUR'],
      options: DISPLAY_CURRENCIES.map((c) => ({ label: c, value: c })),
    },
    {
      name: 'contactEmail',
      type: 'email',
      defaultValue: 'info.sehamlatino@gmail.com',
    },
    {
      name: 'publicSupportNote',
      type: 'textarea',
      localized: true,
    },
  ],
}