import { requireAdminSession } from '@/academy-os/auth/session'
import { AcademySettingsEditor } from '@/academy-os/components/AcademySettingsEditor'
import { PageHeading } from '@/academy-os/components/PageHeading'
import type { AcademySettingsInput } from '@/academy-os/actions/settings'
import { t } from '@/academy-os/i18n/messages'
import { DISPLAY_CURRENCIES, type DisplayCurrency } from '@/lib/catalog-currency'

export default async function SettingsPage() {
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
      <PageHeading
        title={t(locale, 'navSettings')}
        lead={locale === 'ar' ? 'إعدادات تؤثر على الموقع العام' : 'Settings that affect the public website'}
      />
      <AcademySettingsEditor locale={locale} initial={initial} />
    </>
  )
}