import {
  CreditCard,
  GraduationCap,
  History,
  KeyRound,
  Mail,
  MonitorPlay,
  ReceiptText,
  Users,
} from 'lucide-react'
import Link from 'next/link'

import { AttentionCenter, type AttentionItem } from '@/academy-os/components/ui/AttentionCenter'
import { ButtonLink } from '@/academy-os/components/ui/Button'
import { MetricStrip } from '@/academy-os/components/ui/MetricStrip'
import { SectionPanel } from '@/academy-os/components/ui/SectionPanel'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t, tf, type OsLocale } from '@/academy-os/i18n/messages'
import type { OverviewMetrics } from '@/academy-os/lib/dashboard-metrics'
import { formatDateTime, formatMinorAmount, formatNumber } from '@/academy-os/lib/format'
import { statusLabel } from '@/academy-os/lib/status-labels'
import { DISPLAY_CURRENCIES } from '@/lib/catalog-currency'
import { getConfiguredPaymentProvider } from '@/services/payment-provider'

type Props = {
  locale: OsLocale
  metrics: OverviewMetrics
  displayName?: string | null
}

function formatToday(locale: OsLocale): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date())
}

function buildAttention(locale: OsLocale, metrics: OverviewMetrics, paymentConfigured: boolean): AttentionItem[] {
  const items: AttentionItem[] = []
  const nf = (n: number) => formatNumber(n, intlLocale(locale))

  if (metrics.pendingOrders > 0) {
    items.push({
      id: 'pending-orders',
      tone: 'warning',
      icon: ReceiptText,
      title: t(locale, 'attnPendingOrdersTitle'),
      text: t(locale, 'attnPendingOrdersText'),
      badge: { label: nf(metrics.pendingOrders), tone: 'warning' },
      action: { href: '/os/orders?orderStatus=pending', label: t(locale, 'attnActionReview') },
    })
  }
  if (metrics.undeliveredNotifications > 0) {
    items.push({
      id: 'undelivered-email',
      tone: 'danger',
      icon: Mail,
      title: t(locale, 'attnEmailTitle'),
      text: t(locale, 'attnEmailText'),
      badge: { label: nf(metrics.undeliveredNotifications), tone: 'danger' },
      action: { href: '/os/notifications', label: t(locale, 'attnActionReview') },
    })
  }
  if (metrics.publishedLessonsUnverifiedVideo > 0) {
    items.push({
      id: 'unverified-video',
      tone: 'warning',
      icon: MonitorPlay,
      title: t(locale, 'attnVideoTitle'),
      text: t(locale, 'attnVideoText'),
      badge: { label: nf(metrics.publishedLessonsUnverifiedVideo), tone: 'warning' },
      action: { href: '/os/lessons', label: t(locale, 'attnActionReview') },
    })
  }
  if (!paymentConfigured) {
    items.push({
      id: 'payment-provider',
      tone: 'info',
      icon: CreditCard,
      title: t(locale, 'attnPaymentTitle'),
      text: t(locale, 'attnPaymentText'),
      action: { href: '/os/integrations', label: t(locale, 'attnActionSetup') },
    })
  }
  return items
}

export function DashboardHome({ locale, metrics, displayName }: Props) {
  const intl = intlLocale(locale)
  const nf = (n: number) => formatNumber(n, intl)
  const paymentConfigured = getConfiguredPaymentProvider() !== 'unconfigured'
  const attention = buildAttention(locale, metrics, paymentConfigured)
  const revenueRows = DISPLAY_CURRENCIES.map((currency) => ({ currency, ...metrics.revenueByCurrency[currency] }))
  const hasRevenue = revenueRows.some((r) => r.paidOrders > 0)
  const learning = metrics.learning
  const hasLearning = learning.startedLearners > 0 || learning.completedLessonRecords > 0
  const separator = locale === 'ar' ? '، ' : ', '

  return (
    <div className="os-stack">
      <section className="os-welcome" aria-labelledby="os-welcome-title">
        <div>
          <p className="os-welcome__date">{formatToday(locale)}</p>
          <h1 className="os-welcome__title" id="os-welcome-title">
            {t(locale, 'overviewGreeting')}
            {displayName ? `${separator}${displayName}` : ''}
          </h1>
          <p className="os-welcome__lead">{t(locale, 'dashboardWelcomeLead')}</p>
        </div>
        <div className="os-welcome__actions">
          <ButtonLink href="/os/courses/new" variant="secondary">
            {t(locale, 'newCourse')}
          </ButtonLink>
          <ButtonLink href="/os/enrollments">{t(locale, 'grantAccess')}</ButtonLink>
        </div>
      </section>

      <MetricStrip
        label={t(locale, 'dashMetricsLabel')}
        metrics={[
          {
            key: 'students',
            label: t(locale, 'kpiActiveStudents'),
            value: nf(metrics.activeStudents),
            href: '/os/students?status=active',
            icon: Users,
          },
          {
            key: 'access',
            label: t(locale, 'kpiActiveEnrollments'),
            value: nf(metrics.activeEnrollments),
            href: '/os/enrollments?status=active',
            icon: KeyRound,
          },
          {
            key: 'courses',
            label: t(locale, 'kpiPublishedCourses'),
            value: nf(metrics.publishedCourses),
            href: '/os/courses?status=published',
            icon: GraduationCap,
          },
          {
            key: 'orders',
            label: t(locale, 'kpiPendingOrders'),
            value: nf(metrics.pendingOrders),
            href: '/os/orders?orderStatus=pending',
            icon: ReceiptText,
          },
        ]}
      />

      <div className="os-grid-2 os-grid-main-side">
        <div className="os-stack">
          <SectionPanel title={t(locale, 'attentionTitle')} description={t(locale, 'attentionLead')} flush>
            <AttentionCenter items={attention} allClearLabel={t(locale, 'attentionAllClear')} />
          </SectionPanel>

          <SectionPanel
            title={t(locale, 'financeTitle')}
            description={paymentConfigured ? t(locale, 'financeLead') : undefined}
            action={
              hasRevenue ? (
                <Link href="/os/reports" className="os-btn os-btn--quiet os-btn--sm">
                  {t(locale, 'navReports')}
                </Link>
              ) : undefined
            }
          >
            {!paymentConfigured && !hasRevenue ? (
              <div className="os-note">
                <CreditCard size={16} aria-hidden />
                <div>
                  <strong>{t(locale, 'financeNotConfiguredTitle')}</strong>
                  <p>{t(locale, 'financeNotConfiguredText')}</p>
                </div>
              </div>
            ) : hasRevenue ? (
              <div className="os-currency-list">
                {revenueRows.map((row) => (
                  <div key={row.currency} className={`os-currency${row.paidOrders > 0 ? ' has-value' : ''}`}>
                    <span className="os-currency__code">{row.currency}</span>
                    <span className="os-currency__value">{formatMinorAmount(row.netMinor, row.currency, intl)}</span>
                    <span className="os-currency__sub">{tf(locale, 'financePaidOrders', { n: row.paidOrders })}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="os-muted">{t(locale, 'financeNoRevenue')}</p>
            )}
          </SectionPanel>
        </div>

        <div className="os-stack">
          <SectionPanel
            title={t(locale, 'learningTitle')}
            action={
              <Link href="/os/learning-progress" className="os-btn os-btn--quiet os-btn--sm">
                {t(locale, 'viewAll')}
              </Link>
            }
          >
            {hasLearning ? (
              <div className="os-learning-stats">
                <div>
                  <p className="os-learning-stat__value">{nf(learning.startedLearners)}</p>
                  <p className="os-learning-stat__label">{t(locale, 'learningStarted')}</p>
                </div>
                <div>
                  <p className="os-learning-stat__value">{nf(learning.completedLessonRecords)}</p>
                  <p className="os-learning-stat__label">{t(locale, 'learningCompletedLessons')}</p>
                </div>
                <div>
                  <p className="os-learning-stat__value">{nf(learning.activeLearners7d)}</p>
                  <p className="os-learning-stat__label">{t(locale, 'learningActive7d')}</p>
                </div>
              </div>
            ) : (
              <p className="os-muted">{t(locale, 'learningEmpty')}</p>
            )}
          </SectionPanel>

          {metrics.recentEnrollments.length > 0 ? (
            <SectionPanel
              title={t(locale, 'recentEnrollments')}
              flush
              action={
                <Link href="/os/enrollments" className="os-btn os-btn--quiet os-btn--sm">
                  {t(locale, 'viewAll')}
                </Link>
              }
            >
              <ul className="os-feed">
                {metrics.recentEnrollments.map((row) => (
                  <li key={row.id} className="os-feed__item">
                    <span className="os-feed__icon" aria-hidden>
                      <KeyRound size={14} />
                    </span>
                    <div className="os-feed__body">
                      <p className="os-feed__title">
                        {row.studentId ? <Link href={`/os/students/${row.studentId}`}>{row.studentLabel}</Link> : row.studentLabel}
                      </p>
                      <p className="os-feed__meta">
                        {row.courseLabel} · <time dateTime={row.createdAt}>{formatDateTime(row.createdAt, intl)}</time>
                      </p>
                    </div>
                    <EnumBadge domain="enrollmentStatus" value={row.status} locale={locale} />
                  </li>
                ))}
              </ul>
            </SectionPanel>
          ) : null}

          {metrics.recentAudit.length > 0 ? (
            <SectionPanel
              title={t(locale, 'recentActivity')}
              flush
              action={
                <Link href="/os/activity" className="os-btn os-btn--quiet os-btn--sm">
                  {t(locale, 'viewAll')}
                </Link>
              }
            >
              <ul className="os-feed">
                {metrics.recentAudit.map((row, idx) => (
                  <li key={`${row.event}-${row.createdAt}-${idx}`} className="os-feed__item">
                    <span className="os-feed__icon" aria-hidden>
                      <History size={14} />
                    </span>
                    <div className="os-feed__body">
                      <p className="os-feed__title">{statusLabel('auditEvent', row.event, locale).label}</p>
                      <p className="os-feed__meta">
                        {row.subjectType ? `${statusLabel('auditSubject', row.subjectType, locale).label} · ` : ''}
                        <time dateTime={row.createdAt}>{formatDateTime(row.createdAt, intl)}</time>
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </SectionPanel>
          ) : null}
        </div>
      </div>
    </div>
  )
}
