import { StatusBadge } from '@/academy-os/components/StatusBadge'
import { buildIntegrationStatus } from '@/academy-os/lib/integration-status'
import { integrationUiState } from '@/academy-os/lib/integration-labels'
import { t, type OsLocale } from '@/academy-os/i18n/messages'

export function IntegrationsPanel({ locale }: { locale: OsLocale }) {
  const rows = buildIntegrationStatus()

  return (
    <div className="os-panel">
      <h2 className="os-section-title">{t(locale, 'settingsCategoryIntegrations')}</h2>
      <p className="os-lead" style={{ marginTop: 0 }}>
        {t(locale, 'settingsCategoryIntegrationsLead')}
      </p>
      <ul className="os-timeline" style={{ marginTop: 8 }}>
        {rows.map((row) => {
          const tone =
            row.state === 'configured' ||
            row.state === 'externally_verified' ||
            row.state === 'local_validated'
              ? 'ok'
              : row.state === 'unavailable' || row.state === 'failed'
                ? 'warn'
                : 'muted'
          return (
            <li key={row.id}>
              <span className="os-timeline__dot" aria-hidden />
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', width: '100%' }}>
                <div>
                  <strong>{locale === 'ar' ? row.labelAr : row.labelEn}</strong>
                  <p className="os-timeline__meta" style={{ margin: '4px 0 0' }}>
                    {row.detail}
                  </p>
                </div>
                <StatusBadge tone={tone}>{integrationUiState(row, locale)}</StatusBadge>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}