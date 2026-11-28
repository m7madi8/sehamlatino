import { requireAdminSession } from '@/academy-os/auth/session'
import { PageHeading } from '@/academy-os/components/PageHeading'
import { StatusBadge } from '@/academy-os/components/StatusBadge'
import { buildIntegrationStatus } from '@/academy-os/lib/integration-status'
import { t } from '@/academy-os/i18n/messages'

export default async function IntegrationsPage() {
  const { locale } = await requireAdminSession()
  const rows = buildIntegrationStatus()

  return (
    <>
      <PageHeading
        title={t(locale, 'navIntegrations')}
        lead={
          locale === 'ar'
            ? 'حالة الإعداد فقط — لا تُعرض أسرار أو مفاتيح.'
            : 'Configuration signals only — no secrets or keys are shown.'
        }
      />
      <div className="aos-card">
        <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
          {rows.map((row) => (
            <li
              key={row.id}
              style={{
                padding: '0.85rem 0',
                borderBottom: '1px solid var(--aos-border)',
                display: 'grid',
                gap: '0.35rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem' }}>
                <strong>{locale === 'ar' ? row.labelAr : row.labelEn}</strong>
                <StatusBadge tone={row.state === 'configured' ? 'ok' : row.state === 'unavailable' ? 'warn' : 'muted'}>
                  {row.state}
                </StatusBadge>
              </div>
              <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--aos-muted)' }}>{row.detail}</p>
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}