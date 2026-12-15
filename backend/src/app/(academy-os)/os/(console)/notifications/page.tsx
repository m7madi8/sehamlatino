import { Mail, MailWarning } from 'lucide-react'
import Link from 'next/link'
import type { Where } from 'payload'

import { requireAdminSession } from '@/academy-os/auth/session'
import { DataTable } from '@/academy-os/components/ui/DataTable'
import { EmptyState } from '@/academy-os/components/ui/EmptyState'
import { countActive, FilterBar, SelectFilter } from '@/academy-os/components/ui/FilterBar'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { Pagination } from '@/academy-os/components/ui/Pagination'
import { NotificationRetryButton } from '@/academy-os/components/NotificationRetryButton'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t } from '@/academy-os/i18n/messages'
import { formatDateTime } from '@/academy-os/lib/format'
import { parsePageParam } from '@/academy-os/lib/pagination'
import { statusLabel, statusOptions } from '@/academy-os/lib/status-labels'
import { NOTIFICATION_OUTBOX_COLLECTION } from '@/lib/constants'
import { NOTIFICATION_STATUSES, NOTIFICATION_TYPES } from '@/lib/gift-constants'
import { emailProviderConfigured } from '@/services/transactional-email'

const LIMIT = 25

type SearchParams = Promise<{ page?: string; status?: string; type?: string }>

export default async function NotificationsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { payload, locale } = await requireAdminSession()
  const page = parsePageParam(sp.page)
  const intl = intlLocale(locale)
  const status = (NOTIFICATION_STATUSES as readonly string[]).includes(sp.status ?? '') ? sp.status : undefined
  const type = (NOTIFICATION_TYPES as readonly string[]).includes(sp.type ?? '') ? sp.type : undefined

  const where: Where = {}
  if (status) where.status = { equals: status }
  if (type) where.notificationType = { equals: type }

  const result = await payload.find({
    collection: NOTIFICATION_OUTBOX_COLLECTION,
    where,
    sort: '-createdAt',
    limit: LIMIT,
    page,
    depth: 0,
    overrideAccess: true,
  })
  type Row = (typeof result.docs)[number]
  const activeFilters = countActive([status, type])
  const emailReady = emailProviderConfigured()

  return (
    <>
      <PageHeader title={t(locale, 'navNotifications')} description={t(locale, 'notificationsLead')} />
      <div className="os-stack">
        {!emailReady ? (
          <div className="os-note">
            <MailWarning size={16} aria-hidden />
            <div>
              <strong>{t(locale, 'emailNotConfiguredTitle')}</strong>
              <p>
                {t(locale, 'emailNotConfiguredText')}{' '}
                <Link href="/os/settings?tab=integrations">{t(locale, 'navIntegrations')}</Link>
              </p>
            </div>
          </div>
        ) : null}

        <FilterBar
          locale={locale}
          action="/os/notifications"
          label={t(locale, 'navNotifications')}
          activeCount={activeFilters}
          hasRecords={result.totalDocs > 0}
        >
          <SelectFilter
            id="notifications-status"
            name="status"
            label={t(locale, 'fieldNotificationStatus')}
            value={status}
            allLabel={t(locale, 'allStatuses')}
            options={statusOptions('notificationStatus', locale)}
          />
          <SelectFilter
            id="notifications-type"
            name="type"
            label={t(locale, 'fieldNotificationType')}
            value={type}
            allLabel={t(locale, 'allTypes')}
            options={statusOptions('notificationType', locale)}
          />
        </FilterBar>

        {result.docs.length === 0 ? (
          activeFilters > 0 ? (
            <EmptyState
              title={t(locale, 'noResultsTitle')}
              text={t(locale, 'noResultsText')}
              action={{ href: '/os/notifications', label: t(locale, 'clearFilters') }}
            />
          ) : (
            <EmptyState
              icon={Mail}
              title={t(locale, 'notificationsEmptyTitle')}
              text={t(locale, 'notificationsEmptyText')}
            />
          )
        ) : (
          <DataTable<Row>
            caption={t(locale, 'navNotifications')}
            rows={result.docs}
            rowKey={(n) => n.id}
            columns={[
              {
                key: 'type',
                header: t(locale, 'colType'),
                primary: true,
                render: (n) => (
                  <span>
                    <span className="os-table__primary">
                      {statusLabel('notificationType', n.notificationType, locale).label}
                    </span>
                    <span className="os-table__sub os-ltr">{n.recipient}</span>
                  </span>
                ),
              },
              {
                key: 'status',
                header: t(locale, 'colStatus'),
                render: (n) => (
                  <span>
                    <EnumBadge domain="notificationStatus" value={n.status} locale={locale} />
                    {n.status === 'failed' && n.failureReason ? (
                      <span className="os-table__sub" title={n.failureReason}>
                        {n.failureReason.length > 90 ? `${n.failureReason.slice(0, 90)}…` : n.failureReason}
                      </span>
                    ) : null}
                  </span>
                ),
              },
              {
                key: 'attempts',
                header: t(locale, 'colAttempts'),
                render: (n) => <span className="os-num">{n.attemptCount ?? 0}</span>,
              },
              {
                key: 'action',
                header: t(locale, 'colActions'),
                render: (n) =>
                  n.status === 'failed' || n.status === 'not_configured' ? (
                    <NotificationRetryButton id={n.id} locale={locale} />
                  ) : (
                    <span className="os-muted">—</span>
                  ),
              },
              {
                key: 'when',
                header: t(locale, 'colWhen'),
                render: (n) => {
                  const at = n.sentAt ?? n.createdAt
                  return (
                    <span>
                      <time dateTime={at}>{formatDateTime(at, intl)}</time>
                      <span className="os-table__sub">
                        {t(locale, n.sentAt ? 'notificationSentAt' : 'notificationQueuedAt')}
                      </span>
                    </span>
                  )
                },
              },
            ]}
          />
        )}

        <Pagination
          locale={locale}
          basePath="/os/notifications"
          page={page}
          totalPages={result.totalPages}
          totalDocs={result.totalDocs}
          query={{ status, type }}
        />
      </div>
    </>
  )
}