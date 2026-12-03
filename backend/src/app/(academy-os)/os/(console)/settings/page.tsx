import { redirect } from 'next/navigation'

import type { AcademySettingsInput } from '@/academy-os/actions/settings'
import { requireAdminSession } from '@/academy-os/auth/session'
import { AcademySettingsEditor } from '@/academy-os/components/AcademySettingsEditor'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { t } from '@/academy-os/i18n/messages'
import { DISPLAY_CURRENCIES, type DisplayCurrency } from '@/lib/catalog-currency'

type SearchParams = Promise<{ section?: string }>

export default async function SettingsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  if (sp.section === 'integrations') redirect('/os/integrations')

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
      <PageHeader title={t(locale, 'navSettings')} description={t(locale, 'settingsLead')} />
      <AcademySettingsEditor locale={locale} initial={initial} />
    </>
  )
}
