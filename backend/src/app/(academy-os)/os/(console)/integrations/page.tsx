import { Info } from 'lucide-react'

import { requireAdminSession } from '@/academy-os/auth/session'
import { IntegrationsPanel } from '@/academy-os/components/settings/IntegrationsPanel'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { t } from '@/academy-os/i18n/messages'

export default async function IntegrationsPage() {
  const { locale } = await requireAdminSession()

  return (
    <>
      <PageHeader title={t(locale, 'navIntegrations')} description={t(locale, 'integrationsLead')} />
      <div className="os-stack">
        <p className="os-note">
          <Info size={16} aria-hidden />
          <span>{t(locale, 'integrationsNote')}</span>
        </p>
        <IntegrationsPanel locale={locale} />
      </div>
    </>
  )
}
