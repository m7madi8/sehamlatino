import type { AcademySettingsInput } from '@/academy-os/actions/settings'
import { requireAdminSession } from '@/academy-os/auth/session'
import { AcademySettingsEditor } from '@/academy-os/components/AcademySettingsEditor'
import { IntegrationsPanel } from '@/academy-os/components/settings/IntegrationsPanel'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { PageTabs } from '@/academy-os/components/ui/PageTabs'
import { t } from '@/academy-os/i18n/messages'
import { SETTINGS_TABS, parseTab, settingsHref, type SettingsTab } from '@/academy-os/lib/os-routes'
import { DISPLAY_CURRENCIES, type DisplayCurrency } from '@/lib/catalog-currency'
import { Info } from 'lucide-react'

type SearchParams = Promise<{ tab?: string; section?: string }>

export default async function SettingsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const tab = parseTab<SettingsTab>(
    sp.tab ?? (sp.section === 'integrations' ? 'integrations' : undefined),
    SETTINGS_TABS,
    'general',
  )
  const { payload, locale } = await requireAdminSession()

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
      <PageHeader title={t(locale, 'navSettingsIntegrations')} />
      <div className="os-stack">
        <PageTabs
          label={t(locale, 'navSettingsIntegrations')}
          value={tab}
          tabs={[
            { id: 'general', href: settingsHref('general'), label: t(locale, 'navSettings') },
            { id: 'integrations', href: settingsHref('integrations'), label: t(locale, 'navIntegrations') },
          ]}
        />
        {tab === 'integrations' ? (
          <>
            <p className="os-note">
              <Info size={16} aria-hidden />
              <span>{t(locale, 'integrationsNote')}</span>
            </p>
            <IntegrationsPanel locale={locale} />
          </>
        ) : (
          <AcademySettingsEditor locale={locale} initial={initial} />
        )}
      </div>
    </>
  )
}
