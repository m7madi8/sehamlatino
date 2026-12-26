import { requireAdminSession } from '@/academy-os/auth/session'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { t } from '@/academy-os/i18n/messages'
import { RegistrationRequestsTable } from '@/academy-os/views/RegistrationRequestsTable'

type SearchParams = Promise<{ page?: string; status?: string; q?: string; category?: string }>

export default async function RegistrationRequestsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { payload, locale } = await requireAdminSession()

  return (
    <>
      <PageHeader title={t(locale, 'navRegistrationRequests')} description={t(locale, 'regPageLead')} />
      <RegistrationRequestsTable payload={payload} locale={locale} sp={sp} />
    </>
  )
}
