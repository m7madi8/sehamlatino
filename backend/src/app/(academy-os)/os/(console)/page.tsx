import Link from 'next/link'

import { requireAdminSession } from '@/academy-os/auth/session'
import { PageHeading } from '@/academy-os/components/PageHeading'
import { StatusBadge } from '@/academy-os/components/StatusBadge'
import { buildIntegrationStatus } from '@/academy-os/lib/integration-status'
import { loadOverviewMetrics } from '@/academy-os/lib/dashboard-metrics'
import { formatDateTime, formatMinorAmount } from '@/academy-os/lib/format'
import { DISPLAY_CURRENCIES } from '@/lib/catalog-currency'
import { t } from '@/academy-os/i18n/messages'

export default async function AcademyOsOverviewPage() {
  const { payload, user, locale } = await requireAdminSession()
  const metrics = await loadOverviewMetrics(payload)
  const integrations = buildIntegrationStatus()
  const intlLocale = locale === 'ar' ? 'ar-IL' : 'en-US'

  return (
    <>
      <PageHeading
        title={`${t(locale, 'overviewGreeting')}${user.displayName ? `، ${user.displayName}` : ''}`}
        lead={t(locale, 'navOverview')}
        actions={
          <Link href="/os/enrollments" className="aos-btn aos-btn--sm">
            {t(locale, 'grantAccess')}
          </Link>
        }
      />
      <div className="aos-kpis">
        <div className="aos-kpi">
          <small>{t(locale, 'kpiActiveStudents')}</small>
          <strong>{metrics.activeStudents}</strong>
        </div>
        <div className="aos-kpi">
          <small>{t(locale, 'kpiActiveEnrollments')}</small>
          <strong>{metrics.activeEnrollments}</strong>
        </div>
        <div className="aos-kpi">
          <small>{t(locale, 'kpiPublishedCourses')}</small>
          <strong>{metrics.publishedCourses}</strong>
        </div>
        <div className="aos-kpi">
          <small>{t(locale, 'kpiPendingOrders')}</small>
          <strong>{metrics.pendingOrders}</strong>
        </div>
      </div>

      <section className="aos-card">
        <h2 className="aos-h1" style={{ fontSize: '1.05rem', marginBottom: '0.75rem' }}>
          {t(locale, 'kpiVerifiedRevenue')}
        </h2>
        <div className="aos-kpis">
          {DISPLAY_CURRENCIES.map((currency) => {
            const row = metrics.revenueByCurrency[currency]
            const hasSales = row.paidOrders > 0
            return (
              <div className="aos-kpi" key={currency}>
                <small>{currency}</small>
                <strong>{hasSales ? formatMinorAmount(row.netMinor, currency, intlLocale) : '—'}</strong>
                <span style={{ fontSize: '0.75rem', color: 'var(--aos-muted)' }}>
                  {row.paidOrders} {locale === 'ar' ? 'طلب مدفوع' : 'paid orders'}
                </span>
              </div>
            )
          })}
        </div>
        <p style={{ fontSize: '0.82rem', color: 'var(--aos-muted)', margin: '0.75rem 0 0' }}>
          {t(locale, 'paymentNotImplemented')}
        </p>
      </section>

      <section className="aos-card">
        <h2 className="aos-h1" style={{ fontSize: '1.05rem' }}>
          {t(locale, 'navIntegrations')}
        </h2>
        <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
          {integrations.map((row) => (
            <li key={row.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.35rem 0', gap: '1rem' }}>
              <span>{locale === 'ar' ? row.labelAr : row.labelEn}</span>
              <StatusBadge tone={row.state === 'configured' ? 'ok' : 'warn'}>
                {row.state === 'configured' ? t(locale, 'integrationConfigured') : t(locale, 'integrationUnavailable')}
              </StatusBadge>
            </li>
          ))}
        </ul>
        <Link href="/os/integrations" className="aos-btn aos-btn--ghost aos-btn--sm" style={{ marginTop: '0.75rem' }}>
          {t(locale, 'navIntegrations')}
        </Link>
      </section>

      <section className="aos-card">
        <h2 className="aos-h1" style={{ fontSize: '1.05rem' }}>
          {t(locale, 'navActivity')}
        </h2>
        {metrics.recentAudit.length === 0 ? (
          <p className="aos-lead" style={{ margin: 0 }}>
            {t(locale, 'empty')}
          </p>
        ) : (
          <div className="aos-table-wrap">
            <table className="aos-table">
              <thead>
                <tr>
                  <th>{locale === 'ar' ? 'الحدث' : 'Event'}</th>
                  <th>{locale === 'ar' ? 'التاريخ' : 'When'}</th>
                </tr>
              </thead>
              <tbody>
                {metrics.recentAudit.map((row, idx) => (
                  <tr key={`${row.event}-${idx}`}>
                    <td>{row.event}</td>
                    <td>{formatDateTime(row.createdAt, intlLocale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}