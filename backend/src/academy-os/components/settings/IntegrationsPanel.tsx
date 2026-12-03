import { SectionPanel } from '@/academy-os/components/ui/SectionPanel'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { t, type OsLocale } from '@/academy-os/i18n/messages'
import { buildIntegrationStatus } from '@/academy-os/lib/integration-status'

export function IntegrationsPanel({ locale }: { locale: OsLocale }) {
  const rows = buildIntegrationStatus()

  return (
    <SectionPanel title={t(locale, 'integrationsServices')} flush>
      <ul className="os-service-list">
        {rows.map((row) => (
          <li key={row.id} className="os-service">
            <div className="os-service__main">
              <h3 className="os-service__name">{row.name[locale]}</h3>
              <p className="os-service__purpose">{row.purpose[locale]}</p>
              <p className="os-service__detail">{row.detail[locale]}</p>
              {row.settings?.length ? (
                <p className="os-service__settings">
                  <span>{t(locale, 'integrationSettingsNeeded')}</span>{' '}
                  {row.settings.map((name) => (
                    <code key={name} className="os-code" dir="ltr">
                      {name}
                    </code>
                  ))}
                </p>
              ) : null}
            </div>
            <div className="os-service__state">
              <EnumBadge domain="integrationState" value={row.state} locale={locale} />
            </div>
          </li>
        ))}
      </ul>
    </SectionPanel>
  )
}
