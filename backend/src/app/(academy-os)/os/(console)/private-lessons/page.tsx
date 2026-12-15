import { MessageCircle } from 'lucide-react'
import Link from 'next/link'
import type { Where } from 'payload'

import { requireAdminSession } from '@/academy-os/auth/session'
import { DataTable } from '@/academy-os/components/ui/DataTable'
import { EmptyState } from '@/academy-os/components/ui/EmptyState'
import { countActive, FilterBar, SelectFilter } from '@/academy-os/components/ui/FilterBar'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { Pagination } from '@/academy-os/components/ui/Pagination'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t } from '@/academy-os/i18n/messages'
import { formatDateTime } from '@/academy-os/lib/format'
import { parsePageParam } from '@/academy-os/lib/pagination'
import { statusOptions } from '@/academy-os/lib/status-labels'
import { PRIVATE_LESSON_REQUEST_STATUSES } from '@/lib/private-lesson-constants'
import { PRIVATE_LESSON_REQUESTS_COLLECTION } from '@/lib/constants'

const LIMIT = 25

type SearchParams = Promise<{ page?: string; status?: string; q?: string }>

export default async function PrivateLessonsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { payload, locale } = await requireAdminSession()
  const page = parsePageParam(sp.page)
  const intl = intlLocale(locale)
  const q = sp.q?.trim() ?? ''
  const status =
    sp.status && (PRIVATE_LESSON_REQUEST_STATUSES as readonly string[]).includes(sp.status) ? sp.status : undefined

  const where: Where = {}
  if (status) where.status = { equals: status }
  if (q) {
    where.or = [
      { fullName: { contains: q } },
      { email: { contains: q } },
      { whatsappE164: { contains: q.replace(/\D/g, '') || q } },
      { requestReference: { contains: q } },
    ]
  }

  const result = await payload.find({
    collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
    where,
    limit: LIMIT,
    page,
    sort: '-createdAt',
    depth: 0,
    overrideAccess: true,
  })

  type Row = (typeof result.docs)[number]
  const activeFilters = countActive([q, status])

  return (
    <>
      <PageHeader title={t(locale, 'navPrivateLessons')} description={t(locale, 'privateLessonsLead')} />

      <div className="os-stack">
        <FilterBar
          locale={locale}
          action="/os/private-lessons"
          label={t(locale, 'navPrivateLessons')}
          activeCount={activeFilters}
          hasRecords={result.totalDocs > 0}
        >
          <div className="os-field os-field--grow">
            <label className="os-field__label" htmlFor="plr-q">
              {t(locale, 'privateLessonsSearchLabel')}
            </label>
            <input
              id="plr-q"
              name="q"
              type="search"
              className="os-input"
              defaultValue={q}
              placeholder={t(locale, 'privateLessonsSearchPlaceholder')}
              autoComplete="off"
            />
          </div>
          <SelectFilter
            id="plr-status"
            name="status"
            label={t(locale, 'fieldOrderStatus')}
            value={status}
            allLabel={t(locale, 'allStatuses')}
            options={statusOptions('privateLessonRequestStatus', locale)}
          />
        </FilterBar>

        {result.docs.length === 0 ? (
          activeFilters > 0 ? (
            <EmptyState
              title={t(locale, 'noResultsTitle')}
              text={t(locale, 'noResultsText')}
              action={{ href: '/os/private-lessons', label: t(locale, 'clearFilters') }}
            />
          ) : (
            <EmptyState
              icon={MessageCircle}
              title={t(locale, 'privateLessonsEmptyTitle')}
              text={t(locale, 'privateLessonsEmptyText')}
            />
          )
        ) : (
          <DataTable<Row>
            caption={t(locale, 'navPrivateLessons')}
            rows={result.docs}
            rowKey={(r) => r.id}
            columns={[
              {
                key: 'ref',
                header: t(locale, 'plrReference'),
                primary: true,
                render: (r) => (
                  <Link href={`/os/private-lessons/${r.id}`} className="os-table__primary os-mono">
                    {r.requestReference}
                  </Link>
                ),
              },
              {
                key: 'customer',
                header: t(locale, 'colCustomer'),
                render: (r) => (
                  <span>
                    <span>{r.fullName}</span>
                    <span className="os-table__sub os-ltr">{r.email}</span>
                  </span>
                ),
              },
              {
                key: 'offering',
                header: t(locale, 'plrOffering'),
                render: (r) => r.offeringSnapshot?.title ?? '—',
              },
              {
                key: 'status',
                header: t(locale, 'fieldOrderStatus'),
                render: (r) => <EnumBadge domain="privateLessonRequestStatus" value={r.status} locale={locale} />,
              },
              {
                key: 'created',
                header: t(locale, 'orderCreatedAt'),
                render: (r) => formatDateTime(r.createdAt, intl),
              },
            ]}
          />
        )}

        <Pagination
          locale={locale}
          page={page}
          totalPages={result.totalPages}
          basePath="/os/private-lessons"
          query={{ q: q || undefined, status }}
        />
      </div>
    </>
  )
}