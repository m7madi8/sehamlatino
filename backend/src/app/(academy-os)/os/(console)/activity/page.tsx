import { History } from 'lucide-react'
import Link from 'next/link'
import type { Where } from 'payload'

import { requireAdminSession } from '@/academy-os/auth/session'
import { DataTable } from '@/academy-os/components/ui/DataTable'
import { EmptyState } from '@/academy-os/components/ui/EmptyState'
import { countActive, FilterBar, SelectFilter } from '@/academy-os/components/ui/FilterBar'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { Pagination } from '@/academy-os/components/ui/Pagination'
import { StatusBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t } from '@/academy-os/i18n/messages'
import { formatDateTime } from '@/academy-os/lib/format'
import { parsePageParam } from '@/academy-os/lib/pagination'
import { statusLabel, statusOptions } from '@/academy-os/lib/status-labels'
import { SECURITY_AUDIT_COLLECTION } from '@/lib/constants'

const LIMIT = 30
const SUBJECTS = statusOptions('auditSubject', 'en').map((o) => o.value)

const SUBJECT_HREF: Record<string, (id: string) => string> = {
  student: (id) => `/os/students/${id}`,
  course: (id) => `/os/courses/${id}/edit`,
  lesson: (id) => `/os/lessons/${id}/edit`,
  order: (id) => `/os/orders/${id}`,
  payment: (id) => `/os/payments/${id}`,
  gift_voucher: (id) => `/os/gifts/vouchers/${id}`,
  gift_product: (id) => `/os/gifts/products/${id}/edit`,
}

type SearchParams = Promise<{ page?: string; subject?: string }>

export default async function ActivityPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { payload, locale } = await requireAdminSession()
  const page = parsePageParam(sp.page)
  const intl = intlLocale(locale)
  const subject = sp.subject && SUBJECTS.includes(sp.subject) ? sp.subject : undefined

  const where: Where = {}
  if (subject) where.subjectType = { equals: subject }

  const result = await payload.find({
    collection: SECURITY_AUDIT_COLLECTION,
    where,
    limit: LIMIT,
    page,
    sort: '-createdAt',
    depth: 0,
    overrideAccess: true,
  })
  type Row = (typeof result.docs)[number]
  const activeFilters = countActive([subject])

  return (
    <>
      <PageHeader title={t(locale, 'navActivity')} description={t(locale, 'activityLead')} />
      <div className="os-stack">
        <FilterBar
          locale={locale}
          action="/os/activity"
          label={t(locale, 'navActivity')}
          activeCount={activeFilters}
          hasRecords={result.totalDocs > 0}
        >
          <SelectFilter
            id="activity-subject"
            name="subject"
            label={t(locale, 'colSubject')}
            value={subject}
            allLabel={t(locale, 'allSubjects')}
            options={statusOptions('auditSubject', locale)}
          />
        </FilterBar>

        {result.docs.length === 0 ? (
          activeFilters > 0 ? (
            <EmptyState
              title={t(locale, 'noResultsTitle')}
              text={t(locale, 'noResultsText')}
              action={{ href: '/os/activity', label: t(locale, 'clearFilters') }}
            />
          ) : (
            <EmptyState icon={History} title={t(locale, 'activityEmptyTitle')} text={t(locale, 'activityEmptyText')} />
          )
        ) : (
          <DataTable<Row>
            caption={t(locale, 'navActivity')}
            rows={result.docs}
            rowKey={(r) => r.id}
            columns={[
              {
                key: 'event',
                header: t(locale, 'colEvent'),
                primary: true,
                render: (r) => {
                  const { label, tone } = statusLabel('auditEvent', r.event, locale)
                  return tone === 'warning' || tone === 'danger' ? (
                    <StatusBadge tone={tone}>{label}</StatusBadge>
                  ) : (
                    <span className="os-table__primary">{label}</span>
                  )
                },
              },
              {
                key: 'subject',
                header: t(locale, 'colSubject'),
                render: (r) => {
                  if (!r.subjectType) return <span className="os-muted">—</span>
                  const label = statusLabel('auditSubject', r.subjectType, locale).label
                  const href = r.subjectId ? SUBJECT_HREF[r.subjectType]?.(r.subjectId) : undefined
                  const text = (
                    <>
                      {label}
                      {r.subjectId ? (
                        <>
                          {' '}
                          <bdi dir="ltr" className="os-num">#{r.subjectId}</bdi>
                        </>
                      ) : null}
                    </>
                  )
                  return href ? <Link href={href}>{text}</Link> : <span>{text}</span>
                },
              },
              {
                key: 'actor',
                header: t(locale, 'colActor'),
                render: (r) =>
                  r.actorType ? (
                    <span>
                      {statusLabel('actorType', r.actorType, locale).label}
                      {r.actorId ? (
                        <>
                          {' '}
                          <bdi dir="ltr" className="os-muted os-num">#{r.actorId}</bdi>
                        </>
                      ) : null}
                    </span>
                  ) : (
                    <span className="os-muted">—</span>
                  ),
              },
              {
                key: 'when',
                header: t(locale, 'colWhen'),
                render: (r) => (
                  <time dateTime={r.createdAt} className="os-num">
                    {formatDateTime(r.createdAt, intl)}
                  </time>
                ),
              },
            ]}
          />
        )}

        <Pagination
          locale={locale}
          basePath="/os/activity"
          page={page}
          totalPages={result.totalPages}
          totalDocs={result.totalDocs}
          query={{ subject }}
        />
      </div>
    </>
  )
}
