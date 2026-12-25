import type { Payload, Where } from 'payload'

import { PendingRequestRowActions } from '@/academy-os/components/PendingRequestRowActions'
import { DataTable } from '@/academy-os/components/ui/DataTable'
import { EmptyState } from '@/academy-os/components/ui/EmptyState'
import { countActive, FilterBar, SelectFilter } from '@/academy-os/components/ui/FilterBar'
import { Pagination } from '@/academy-os/components/ui/Pagination'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t, type OsLocale } from '@/academy-os/i18n/messages'
import { formatDateTime } from '@/academy-os/lib/format'
import { parsePageParam } from '@/academy-os/lib/pagination'
import { statusOptions } from '@/academy-os/lib/status-labels'
import { REGISTRATION_REQUESTS_COLLECTION } from '@/lib/constants'
import { isRegistrationReviewPending, REGISTRATION_REQUEST_STATUSES } from '@/lib/registration-constants'

const LIMIT = 25

type Props = {
  payload: Payload
  locale: OsLocale
  sp: { page?: string; status?: string; q?: string }
}

export async function RegistrationRequestsTable({ payload, locale, sp }: Props) {
  const page = parsePageParam(sp.page)
  const intl = intlLocale(locale)
  const q = sp.q?.trim() ?? ''
  const status =
    sp.status && (REGISTRATION_REQUEST_STATUSES as readonly string[]).includes(sp.status) ? sp.status : undefined

  const where: Where = {}
  if (status) where.status = { equals: status }
  if (q) {
    where.or = [
      { fullName: { contains: q } },
      { email: { contains: q } },
      { whatsappE164: { contains: q.replace(/\D/g, '') || q } },
      { requestReference: { contains: q } },
      { location: { contains: q } },
    ]
  }

  const result = await payload.find({
    collection: REGISTRATION_REQUESTS_COLLECTION,
    where,
    limit: LIMIT,
    page,
    sort: '-createdAt',
    depth: 1,
    overrideAccess: true,
  })

  type Row = (typeof result.docs)[number]
  const activeFilters = countActive([q, status])
  const clearHref = '/os/registration-requests'

  const columns = [
    {
      key: 'requestReference',
      header: t(locale, 'regColReference'),
      primary: true,
      render: (row: Row) => <span className="os-table__primary os-mono">{row.requestReference}</span>,
    },
    { key: 'fullName', header: t(locale, 'regColName'), render: (row: Row) => row.fullName },
    { key: 'phone', header: t(locale, 'regColPhone'), render: (row: Row) => row.whatsappE164 },
    { key: 'location', header: t(locale, 'regColLocation'), render: (row: Row) => row.location },
    {
      key: 'service',
      header: t(locale, 'regColService'),
      render: (row: Row) => {
        const snap = row.serviceSnapshot as { title?: string } | null
        return snap?.title ?? row.serviceKind
      },
    },
    {
      key: 'status',
      header: t(locale, 'regColStatus'),
      render: (row: Row) => <EnumBadge domain="registrationRequestStatus" value={row.status} locale={locale} />,
    },
    {
      key: 'createdAt',
      header: t(locale, 'regColDate'),
      render: (row: Row) => formatDateTime(row.createdAt, intl),
    },
    {
      key: 'actions',
      header: t(locale, 'colActions'),
      actions: true,
      render: (row: Row) => (
        <PendingRequestRowActions
          locale={locale}
          kind="registration"
          requestId={row.id}
          detailsHref={`/os/registration-requests/${row.id}`}
          canDelete={isRegistrationReviewPending(row.status as (typeof REGISTRATION_REQUEST_STATUSES)[number])}
        />
      ),
    },
  ]

  return (
    <div className="os-stack">
      <FilterBar
        locale={locale}
        action="/os/registration-requests"
        label={t(locale, 'navRegistrationRequests')}
        activeCount={activeFilters}
        hasRecords={result.totalDocs > 0 || activeFilters > 0}
      >
        <div className="os-field os-field--grow">
          <label className="os-field__label" htmlFor="reg-q">
            {t(locale, 'privateLessonsSearchLabel')}
          </label>
          <input
            id="reg-q"
            name="q"
            type="search"
            className="os-input"
            defaultValue={q}
            placeholder={t(locale, 'privateLessonsSearchPlaceholder')}
            autoComplete="off"
          />
        </div>
        <SelectFilter
          id="reg-status"
          name="status"
          label={t(locale, 'fieldOrderStatus')}
          value={status}
          allLabel={t(locale, 'allStatuses')}
          options={statusOptions('registrationRequestStatus', locale)}
        />
      </FilterBar>

      {result.docs.length === 0 ? (
        activeFilters > 0 ? (
          <EmptyState
            title={t(locale, 'noResultsTitle')}
            text={t(locale, 'noResultsText')}
            action={{ href: clearHref, label: t(locale, 'clearFilters') }}
          />
        ) : (
          <EmptyState title={t(locale, 'regEmptyTitle')} text={t(locale, 'regEmptyLead')} />
        )
      ) : (
        <>
          <DataTable
            caption={t(locale, 'navRegistrationRequests')}
            columns={columns}
            rows={result.docs}
            rowKey={(row) => String(row.id)}
          />
          <Pagination
            locale={locale}
            basePath="/os/registration-requests"
            page={page}
            totalPages={result.totalPages}
            totalDocs={result.totalDocs}
            query={{ status, q: q || undefined }}
          />
        </>
      )}
    </div>
  )
}