import {
  BookOpen,
  ClipboardList,
  GraduationCap,
  ShoppingBag,
  Users,
} from 'lucide-react'
import Link from 'next/link'

import type { OverviewMetrics } from '@/academy-os/lib/dashboard-metrics'
import { buildIntegrationStatus } from '@/academy-os/lib/integration-status'
import { integrationNeedsAttention, integrationUiState } from '@/academy-os/lib/integration-labels'
import { formatDateTime, formatMinorAmount } from '@/academy-os/lib/format'
import { StatusBadge } from '@/academy-os/components/StatusBadge'
import { DISPLAY_CURRENCIES } from '@/lib/catalog-currency'
import { getConfiguredPaymentProvider } from '@/services/payment-provider'
import { t, type OsLocale } from '@/academy-os/i18n/messages'

type Props = {
  locale: OsLocale
  metrics: OverviewMetrics
  displayName?: string | null
}

function formatToday(locale: OsLocale): string {
  const tag = locale === 'ar' ? 'ar-IL' : 'en-US'
  return new Intl.DateTimeFormat(tag, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date())
}

export function DashboardHome({ locale, metrics, displayName }: Props) {
  const intlLocale = locale === 'ar' ? 'ar-IL' : 'en-US'
  const payment = getConfiguredPaymentProvider()
  const integrations = buildIntegrationStatus()
  const attentionIntegrations = integrationNeedsAttention(integrations).filter((r) =>
    ['payment', 'bunny-playback', 'bunny-mgmt'].includes(r.id),
  )

  const primaryCurrency = DISPLAY_CURRENCIES[0]
  const primaryRevenue = primaryCurrency ? metrics.revenueByCurrency[primaryCurrency] : undefined
  const hasRevenue = primaryRevenue && primaryRevenue.paidOrders > 0

  const pendingLabel =
    metrics.pendingOrders === 1
      ? t(locale, 'attentionOrders_one')
      : `${metrics.pendingOrders} ${t(locale, 'attentionOrders')}`

  return (
    <div className="os-dashboard">
      <section className="os-bento">
        <div className="os-surface os-bento__welcome">
          <p className="os-welcome__date">{formatToday(locale)}</p>
          <h2 className="os-welcome__title">
            {t(locale, 'overviewGreeting')}
            {displayName ? `، ${displayName}` : ''}
          </h2>
          <p className="os-lead os-welcome__lead" style={{ margin: 0 }}>
            {t(locale, 'dashboardWelcomeLead')}
          </p>
          <div className="aos-actions" style={{ marginTop: '1.25rem' }}>
            <Link href="/os/enrollments" className="aos-btn aos-btn--sm">
              {t(locale, 'grantAccess')}
            </Link>
          </div>
        </div>

        <article className="os-metric os-bento__students">
          <Users className="os-metric__icon" size={20} strokeWidth={1.75} />
          <span className="os-metric__label">{t(locale, 'kpiActiveStudents')}</span>
          <span className="os-metric__value">{metrics.activeStudents}</span>
        </article>

        <article className="os-metric os-bento__revenue">
          <span className="os-metric__label">{t(locale, 'kpiVerifiedRevenue')}</span>
          {payment === 'unconfigured' ? (
            <>
              <span className="os-metric__value" style={{ fontSize: '1.35rem' }}>
                {t(locale, 'financeSetupTitle')}
              </span>
              <p className="os-metric__hint">{t(locale, 'financeSetupLead')}</p>
              <Link href="/os/settings?section=integrations" className="aos-btn aos-btn--sm" style={{ width: 'fit-content' }}>
                {t(locale, 'settingsCategoryIntegrations')}
              </Link>
            </>
          ) : (
            <>
              <span className="os-metric__value">
                {hasRevenue && primaryCurrency
                  ? formatMinorAmount(primaryRevenue!.netMinor, primaryCurrency, intlLocale)
                  : '—'}
              </span>
              <p className="os-metric__hint">
                {DISPLAY_CURRENCIES.map((c) => {
                  const row = metrics.revenueByCurrency[c]
                  if (!row.paidOrders) return null
                  return (
                    <span key={c} style={{ display: 'block' }}>
                      {c}: {formatMinorAmount(row.netMinor, c, intlLocale)} ({row.paidOrders}{' '}
                      {locale === 'ar' ? 'طلب' : 'orders'})
                    </span>
                  )
                })}
                {!hasRevenue ? (locale === 'ar' ? 'لا إيراد مُحقق بعد' : 'No verified revenue yet') : null}
              </p>
            </>
          )}
        </article>

        <article className="os-metric os-bento__orders">
          <ShoppingBag className="os-metric__icon" size={20} strokeWidth={1.75} />
          <span className="os-metric__label">{t(locale, 'kpiPendingOrders')}</span>
          <span className="os-metric__value">{metrics.pendingOrders}</span>
        </article>

        <article className="os-metric os-bento__courses">
          <GraduationCap className="os-metric__icon" size={20} strokeWidth={1.75} />
          <span className="os-metric__label">{t(locale, 'kpiPublishedCourses')}</span>
          <span className="os-metric__value">{metrics.publishedCourses}</span>
        </article>

        <article className="os-metric os-bento__enrollments">
          <ClipboardList className="os-metric__icon" size={20} strokeWidth={1.75} />
          <span className="os-metric__label">{t(locale, 'kpiActiveEnrollments')}</span>
          <span className="os-metric__value">{metrics.activeEnrollments}</span>
        </article>
      </section>

      {metrics.pendingOrders > 0 ? (
        <section className="os-attention" aria-live="polite">
          <div>
            <p className="os-attention__label">{t(locale, 'attentionTitle')}</p>
            <p className="os-attention__value">{pendingLabel}</p>
          </div>
          <Link href="/os/orders" className="aos-btn aos-btn--sm">
            {t(locale, 'navOrders')}
          </Link>
        </section>
      ) : null}

      {attentionIntegrations.length > 0 ? (
        <section className="os-panel">
          <h2 className="os-section-title">{t(locale, 'integrationWarningTitle')}</h2>
          <ul className="os-timeline">
            {attentionIntegrations.map((row) => (
              <li key={row.id}>
                <span className="os-timeline__dot" aria-hidden />
                <div>
                  <strong>{locale === 'ar' ? row.labelAr : row.labelEn}</strong>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 4, flexWrap: 'wrap' }}>
                    <StatusBadge tone="warn">{integrationUiState(row, locale)}</StatusBadge>
                    <span className="os-timeline__meta">{row.detail}</span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <Link href="/os/settings?section=integrations" className="aos-btn aos-btn--ghost aos-btn--sm" style={{ marginTop: 12 }}>
            {t(locale, 'settingsCategoryIntegrations')}
          </Link>
        </section>
      ) : null}

      <section className="os-panel">
        <h2 className="os-section-title">{t(locale, 'recentEnrollments')}</h2>
        {metrics.recentEnrollments.length === 0 ? (
          <p className="os-lead" style={{ margin: 0 }}>
            {t(locale, 'empty')}
          </p>
        ) : (
          <ul className="os-timeline">
            {metrics.recentEnrollments.map((row) => (
              <li key={row.id}>
                <span className="os-timeline__dot" aria-hidden />
                <div>
                  <strong>{row.studentLabel}</strong>
                  <div className="os-timeline__meta">
                    {row.courseLabel} · {formatDateTime(row.createdAt, intlLocale)}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="os-panel">
        <h2 className="os-section-title">
          <BookOpen size={18} style={{ verticalAlign: 'middle', marginInlineEnd: 6 }} />
          {t(locale, 'navActivity')}
        </h2>
        {metrics.recentAudit.length === 0 ? (
          <p className="os-lead" style={{ margin: 0 }}>
            {t(locale, 'empty')}
          </p>
        ) : (
          <ul className="os-timeline">
            {metrics.recentAudit.map((row, idx) => (
              <li key={`${row.event}-${idx}`}>
                <span className="os-timeline__dot" aria-hidden />
                <div>
                  <strong>{row.event}</strong>
                  <div className="os-timeline__meta">{formatDateTime(row.createdAt, intlLocale)}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Link href="/os/activity" className="aos-btn aos-btn--ghost aos-btn--sm" style={{ marginTop: 12 }}>
          {t(locale, 'navActivity')}
        </Link>
      </section>
    </div>
  )
}