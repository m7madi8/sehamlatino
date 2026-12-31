import Link from 'next/link'

import { DataTable } from '@/academy-os/components/ui/DataTable'
import { ViewDetailsLink } from '@/academy-os/components/ui/ViewDetailsLink'
import { hasWhatsAppPhone, WhatsAppContact } from '@/academy-os/components/ui/WhatsAppContact'
import { MetricStrip } from '@/academy-os/components/ui/MetricStrip'
import { SectionPanel } from '@/academy-os/components/ui/SectionPanel'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t, type OsLocale } from '@/academy-os/i18n/messages'
import type { OverviewMetrics } from '@/academy-os/lib/dashboard-metrics'
import { formatDateTime, formatMinorAmount, formatNumber } from '@/academy-os/lib/format'
import { plrNextActionKey } from '@/academy-os/lib/plr-next-action'
import { statusLabel } from '@/academy-os/lib/status-labels'
import { isDisplayCurrency } from '@/lib/catalog-currency'
import { getConfiguredPaymentProvider } from '@/services/payment-provider'

type Props = {
  locale: OsLocale
  metrics: OverviewMetrics
}

type AttentionRow = {
  id: string
  title: string
  detail: string
  count?: string
  href: string
  action: string
}

function buildAttention(locale: OsLocale, metrics: OverviewMetrics, paymentConfigured: boolean): AttentionRow[] {
  const items: AttentionRow[] = []
  const review = t(locale, 'attnActionReview')

  if (metrics.undeliveredNotifications > 0) {
    items.push({
      id: 'undelivered-email',
      title: t(locale, 'attnEmailTitle'),
      detail: t(locale, 'attnEmailText'),
      count: String(metrics.undeliveredNotifications),
      href: '/os/notifications?status=failed',
      action: review,
    })
  }
  if (metrics.publishedLessonsUnverifiedVideo > 0) {
    items.push({
      id: 'unverified-video',
      title: t(locale, 'attnVideoTitle'),
      detail: t(locale, 'attnVideoText'),
      count: String(metrics.publishedLessonsUnverifiedVideo),
      href: '/os/lessons',
      action: review,
    })
  }
  if (!paymentConfigured) {
    items.push({
      id: 'payment-provider',
      title: t(locale, 'attnPaymentTitle'),
      detail: t(locale, 'attnPaymentText'),
      href: '/os/settings?tab=integrations',
      action: t(locale, 'attnActionSetup'),
    })
  }
  if (metrics.hypPaymentsNeedingReview > 0) {
    items.push({
      id: 'hyp-payment-review',
      title: t(locale, 'attnHypReviewTitle'),
      detail: t(locale, 'attnHypReviewText'),
      count: String(metrics.hypPaymentsNeedingReview),
      href: '/os/orders?tab=payments',
      action: review,
    })
  }
  return items
}

export function DashboardHome({ locale, metrics }: Props) {
  const intl = intlLocale(locale)
  const paymentConfigured = getConfiguredPaymentProvider() !== 'unconfigured'
  const attention = buildAttention(locale, metrics, paymentConfigured)

  return (
    <div className="os-stack">
      <header className="os-masthead">
        <h1 className="os-masthead__title">{t(locale, 'navOverview')}</h1>
      </header>

      <MetricStrip
        label={t(locale, 'dashMetricsLabel')}
        metrics={[
          {
            key: 'orders',
            label: t(locale, 'kpiPendingOrders'),
            value: formatNumber(metrics.pendingOrders, intl),
            href: '/os/orders?orderStatus=pending',
          },
          {
            key: 'plr',
            label: t(locale, 'kpiPrivateLessons'),
            value: formatNumber(metrics.pendingPrivateLessons, intl),
            href: '/os/services',
          },
          {
            key: 'payments',
            label: t(locale, 'kpiPaymentsDue'),
            value: formatNumber(metrics.paymentFollowUp.length, intl),
            href: '/os/orders?tab=payments&verification=unverified',
          },
          {
            key: 'students',
            label: t(locale, 'kpiActiveStudents'),
            value: formatNumber(metrics.activeStudents, intl),
            href: '/os/students',
          },
        ]}
      />

      {metrics.orderQueue.length > 0 ? (
        <SectionPanel
          title={t(locale, 'queueOrders')}
          flush
          action={
            <Link href="/os/orders?orderStatus=pending" className="os-btn os-btn--quiet os-btn--sm">
              {t(locale, 'viewAll')}
            </Link>
          }
        >
          <DataTable
            bare
            caption={t(locale, 'queueOrders')}
            rows={metrics.orderQueue}
            rowKey={(r) => r.id}
            columns={[
              {
                key: 'ref',
                header: t(locale, 'colReference'),
                primary: true,
                render: (r) => <span className="os-table__primary os-mono">{r.reference}</span>,
              },
              {
                key: 'customer',
                header: t(locale, 'colCustomer'),
                render: (r) => r.customer,
              },
              {
                key: 'amount',
                header: t(locale, 'colAmount'),
                numeric: true,
                render: (r) =>
                  isDisplayCurrency(r.currency) ? formatMinorAmount(r.totalMinor, r.currency, intl) : '—',
              },
              {
                key: 'status',
                header: t(locale, 'colStatus'),
                render: (r) => <EnumBadge domain="orderStatus" value={r.status} locale={locale} />,
              },
              {
                key: 'action',
                header: t(locale, 'colActions'),
                actions: true,
                render: (r) => (
                  <div className="os-table-row-actions">
                    <ViewDetailsLink href={`/os/orders/${r.id}`} locale={locale} />
                    <Link href={`/os/orders/${r.id}`} className="os-queue__action">
                      {t(locale, 'attnActionReview')}
                    </Link>
                  </div>
                ),
              },
            ]}
          />
        </SectionPanel>
      ) : null}

      {metrics.privateLessonQueue.length > 0 ? (
        <SectionPanel
          title={t(locale, 'queuePrivateLessons')}
          flush
          action={
            <Link href="/os/services" className="os-btn os-btn--quiet os-btn--sm">
              {t(locale, 'viewAll')}
            </Link>
          }
        >
          <DataTable
            bare
            caption={t(locale, 'queuePrivateLessons')}
            rows={metrics.privateLessonQueue}
            rowKey={(r) => r.id}
            columns={[
              {
                key: 'ref',
                header: t(locale, 'plrReference'),
                primary: true,
                render: (r) => <span className="os-table__primary os-mono">{r.reference}</span>,
              },
              {
                key: 'customer',
                header: t(locale, 'colCustomer'),
                render: (r) => r.customer,
              },
              {
                key: 'status',
                header: t(locale, 'colStatus'),
                render: (r) => <EnumBadge domain="privateLessonRequestStatus" value={r.status} locale={locale} />,
              },
              {
                key: 'when',
                header: t(locale, 'orderCreatedAt'),
                nowrap: true,
                render: (r) => <time dateTime={r.createdAt} suppressHydrationWarning>
                    {formatDateTime(r.createdAt, intl)}
                  </time>,
              },
              {
                key: 'action',
                header: t(locale, 'colActions'),
                actions: true,
                render: (r) => {
                  const next = plrNextActionKey(r.status)
                  return (
                    <div className="os-table-row-actions">
                      {hasWhatsAppPhone(r.whatsappE164) ? (
                        <WhatsAppContact locale={locale} e164={r.whatsappE164} layout="button" />
                      ) : null}
                      <ViewDetailsLink href={`/os/private-lessons/${r.id}`} locale={locale} />
                      {next ? (
                        <Link href={`/os/private-lessons/${r.id}`} className="os-queue__action">
                          {t(locale, next)}
                        </Link>
                      ) : null}
                    </div>
                  )
                },
              },
            ]}
          />
        </SectionPanel>
      ) : null}

      {metrics.paymentFollowUp.length > 0 ? (
        <SectionPanel
          title={t(locale, 'queuePayments')}
          flush
          action={
            <Link href="/os/orders?tab=payments&verification=unverified" className="os-btn os-btn--quiet os-btn--sm">
              {t(locale, 'viewAll')}
            </Link>
          }
        >
          <DataTable
            bare
            caption={t(locale, 'queuePayments')}
            rows={metrics.paymentFollowUp}
            rowKey={(r) => r.paymentId}
            columns={[
              {
                key: 'ref',
                header: t(locale, 'colReference'),
                primary: true,
                render: (r) => (
                  <span className="os-table__primary os-mono">{r.orderReference || `#${r.paymentId}`}</span>
                ),
              },
              {
                key: 'amount',
                header: t(locale, 'colAmount'),
                numeric: true,
                render: (r) => formatMinorAmount(r.amountMinor, r.currency, intl),
              },
              {
                key: 'status',
                header: t(locale, 'colVerification'),
                render: (r) => (
                  <EnumBadge domain="paymentVerification" value={r.verificationStatus} locale={locale} />
                ),
              },
              {
                key: 'when',
                header: t(locale, 'orderCreatedAt'),
                nowrap: true,
                render: (r) => <time dateTime={r.createdAt} suppressHydrationWarning>
                    {formatDateTime(r.createdAt, intl)}
                  </time>,
              },
              {
                key: 'action',
                header: t(locale, 'colActions'),
                actions: true,
                render: (r) => (
                  <div className="os-table-row-actions">
                    <ViewDetailsLink href={`/os/payments/${r.paymentId}`} locale={locale} />
                    <Link href={`/os/payments/${r.paymentId}`} className="os-queue__action">
                      {t(locale, 'attnActionReview')}
                    </Link>
                  </div>
                ),
              },
            ]}
          />
        </SectionPanel>
      ) : null}

      {attention.length > 0 ? (
        <SectionPanel title={t(locale, 'attentionTitle')} flush>
          <DataTable
            bare
            caption={t(locale, 'attentionTitle')}
            rows={attention}
            rowKey={(r) => r.id}
            columns={[
              {
                key: 'title',
                header: t(locale, 'colType'),
                primary: true,
                render: (r) => (
                  <span>
                    <span className="os-table__primary">{r.title}</span>
                    <span className="os-table__sub">{r.detail}</span>
                  </span>
                ),
              },
              {
                key: 'count',
                header: '#',
                numeric: true,
                render: (r) => (r.count ? <span className="os-num">{r.count}</span> : '—'),
              },
              {
                key: 'action',
                header: t(locale, 'colActions'),
                actions: true,
                render: (r) => (
                  <Link href={r.href} className="os-queue__action">
                    {r.action}
                  </Link>
                ),
              },
            ]}
          />
        </SectionPanel>
      ) : null}

      {metrics.recentAudit.length > 0 ? (
        <SectionPanel
          title={t(locale, 'recentActivity')}
          flush
          action={
            <Link href="/os/admins?tab=activity" className="os-btn os-btn--quiet os-btn--sm">
              {t(locale, 'viewAll')}
            </Link>
          }
        >
          <DataTable
            bare
            caption={t(locale, 'recentActivity')}
            rows={metrics.recentAudit}
            rowKey={(r) => `${r.event}-${r.createdAt}-${r.actorId ?? ''}-${r.subjectType ?? ''}`}
            columns={[
              {
                key: 'event',
                header: t(locale, 'colType'),
                primary: true,
                render: (r) => (
                  <span>
                    <span className="os-table__primary">
                      {statusLabel('auditEvent', r.event, locale).label}
                    </span>
                    {r.subjectType ? (
                      <span className="os-table__sub">
                        {statusLabel('auditSubject', r.subjectType, locale).label}
                      </span>
                    ) : null}
                  </span>
                ),
              },
              {
                key: 'when',
                header: t(locale, 'colWhen'),
                nowrap: true,
                render: (r) => <time dateTime={r.createdAt} suppressHydrationWarning>
                    {formatDateTime(r.createdAt, intl)}
                  </time>,
              },
            ]}
          />
        </SectionPanel>
      ) : null}
    </div>
  )
}
