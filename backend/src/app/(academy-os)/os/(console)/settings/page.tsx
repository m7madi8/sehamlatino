import { Suspense } from 'react'

import { requireAdminSession } from '@/academy-os/auth/session'
import { AcademySettingsEditor } from '@/academy-os/components/AcademySettingsEditor'
import { IntegrationsPanel } from '@/academy-os/components/settings/IntegrationsPanel'
import { SettingsSectionNav } from '@/academy-os/components/settings/SettingsSectionNav'
import type { AcademySettingsInput } from '@/academy-os/actions/settings'
import { t } from '@/academy-os/i18n/messages'
import { DISPLAY_CURRENCIES, type DisplayCurrency } from '@/lib/catalog-currency'

type SearchParams = Promise<{ section?: string }>

export default async function SettingsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { payload, locale } = await requireAdminSession()
  const section = sp.section === 'integrations' ? 'integrations' : 'academy'

  const [base, ar, en] = await Promise.all([
    payload.findGlobal({ slug: 'academy-settings', depth: 0, overrideAccess: true }),
    payload.findGlobal({ slug: 'academy-settings', depth: 0, locale: 'ar', overrideAccess: true }),
    payload.findGlobal({ slug: 'academy-settings', depth: 0, locale: 'en', overrideAccess: true }),
  ])

  const initial: AcademySettingsInput = {
    academyName: base.academyName,
    defaultLocale: (base.defaultLocale as 'ar' | 'en') ?? 'ar',
    supportedDisplayCurrencies: (base.supportedDisplayCurrencies ?? DISPLAY_CURRENCIES) as DisplayCurrency[],
    contactEmail: base.contactEmail ?? '',
    publicSupportNoteAr: ar.publicSupportNote ?? '',
    publicSupportNoteEn: en.publicSupportNote ?? '',
  }

  return (
  <>
      <header className="os-page-intro">
        <p className="aos-lead" style={{ margin: 0 }}>
          {locale === 'ar' ? 'كل ما يخص أكاديميتك في مكان واحد' : 'Everything about your academy in one place'}
        </p>
      </header>
      <Suspense fallback={null}>
        <SettingsSectionNav locale={locale} />
      </Suspense>
      {section === 'integrations' ? (
        <IntegrationsPanel locale={locale} />
      ) : (
        <div className="os-panel">
          <h2 className="os-section-title">{t(locale, 'settingsCategoryAcademy')}</h2>
          <AcademySettingsEditor locale={locale} initial={initial} />
        </div>
      )}
    </>
  )
}