'use client'

import { Link2, School } from 'lucide-react'
import { useRouter, useSearchParams } from 'next/navigation'

import { t, type OsLocale } from '@/academy-os/i18n/messages'

type Section = 'academy' | 'integrations'

export function SettingsSectionNav({ locale }: { locale: OsLocale }) {
  const sp = useSearchParams()
  const router = useRouter()
  const active = (sp.get('section') as Section | null) ?? 'academy'

  const items: { id: Section; icon: typeof School; title: string; lead: string }[] = [
    {
      id: 'academy',
      icon: School,
      title: t(locale, 'settingsCategoryAcademy'),
      lead: locale === 'ar' ? 'الاسم، العملات، وملاحظات الدعم' : 'Name, currencies, support notes',
    },
    {
      id: 'integrations',
      icon: Link2,
      title: t(locale, 'settingsCategoryIntegrations'),
      lead: t(locale, 'settingsCategoryIntegrationsLead'),
    },
  ]

  return (
    <div className="os-settings-grid" role="tablist">
      {items.map((item) => {
        const Icon = item.icon
        const isActive = active === item.id
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            className={`os-settings-tile${isActive ? ' is-active' : ''}`}
            onClick={() => router.replace(`/os/settings?section=${item.id}`, { scroll: false })}
          >
            <Icon size={20} strokeWidth={1.75} />
            <span>
              <strong>{item.title}</strong>
              <small>{item.lead}</small>
            </span>
          </button>
        )
      })}
    </div>
  )
}