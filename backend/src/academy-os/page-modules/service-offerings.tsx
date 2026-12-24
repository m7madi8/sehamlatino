import { requireAdminSession } from '@/academy-os/auth/session'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { t } from '@/academy-os/i18n/messages'
import { ServiceOfferingsTable } from '@/academy-os/views/ServiceOfferingsTable'

export default async function ServiceOfferingsPage() {
  const { payload, locale } = await requireAdminSession()

  return (
    <>
      <PageHeader
        title={t(locale, 'navServiceOfferings')}
        description={t(locale, 'regPageLead')}
      />
      <ServiceOfferingsTable payload={payload} locale={locale} />
    </>
  )
}