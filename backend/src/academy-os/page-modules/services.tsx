import { requireAdminSession } from '@/academy-os/auth/session'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { t } from '@/academy-os/i18n/messages'
import { ServicesRequestsTable } from '@/academy-os/views/ServicesRequestsTable'

type SearchParams = Promise<{ page?: string; status?: string; q?: string; category?: string; kind?: string }>

export default async function ServicesPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { payload, locale } = await requireAdminSession()

  return (
    <>
      <PageHeader title={t(locale, 'navServices')} description={t(locale, 'servicesLead')} />
      <ServicesRequestsTable payload={payload} locale={locale} sp={sp} />
    </>
  )
}
