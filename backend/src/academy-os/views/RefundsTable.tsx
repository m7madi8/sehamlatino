import { Undo2 } from 'lucide-react'
import type { Payload } from 'payload'

import { DataTable } from '@/academy-os/components/ui/DataTable'
import { ViewDetailsLink } from '@/academy-os/components/ui/ViewDetailsLink'
import { EmptyState } from '@/academy-os/components/ui/EmptyState'
import { countActive, FilterBar, SelectFilter } from '@/academy-os/components/ui/FilterBar'
import { Pagination } from '@/academy-os/components/ui/Pagination'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t, type OsLocale } from '@/academy-os/i18n/messages'
import { formatDateTime, formatMinorAmount } from '@/academy-os/lib/format'
import { parsePageParam } from '@/academy-os/lib/pagination'
import { REFUND_STATUSES } from '@/lib/commerce-constants'
import { REFUNDS_COLLECTION } from '@/lib/constants'

const LIMIT = 25

type Props = {
  payload: Payload
  locale: OsLocale
  sp: { page?: string; status?: string }
}

export async function RefundsTable({ payload, locale, sp }: Props) {
  const page = parsePageParam(sp.page)
  const intl = intlLocale(locale)
  const statusFilter =
    sp.status && (REFUND_STATUSES as readonly string[]).includes(sp.status) ? sp.status : undefined

  const result = await payload.find({
    collection: REFUNDS_COLLECTION,
    where: statusFilter ? { status: { equals: statusFilter } } : undefined,
    limit: LIMIT,
    page,
    sort: '-createdAt',
    depth: 1,
    overrideAccess: true,
  })
  type Row = (typeof result.docs)[number]
  const activeFilters = countActive([statusFilter])

  return (
    <div className="os-stack">
      <FilterBar
        locale={locale}
        action="/os/orders"
        label={t(locale, 'navRefunds')}
        activeCount={activeFilters}
        hasRecords={result.totalDocs > 0}
        hiddenFields={{ tab: 'refunds' }}
      >
        <SelectFilter
          id="refunds-status"
          name="status"
          label={t(locale, 'refundsFilterStatus')}
          value={statusFilter}
          allLabel={t(locale, 'allStatuses')}
          options={REFUND_STATUSES.map((s) => ({ value: s, label: s }))}
        />
      </FilterBar>

      {result.docs.length === 0 ? (
        <EmptyState icon={Undo2} title={t(locale, 'refundsEmptyTitle')} text={t(locale, 'refundsEmptyText')} />
      ) : (
        <DataTable<Row>
          caption={t(locale, 'navRefunds')}
          rows={result.docs}
          rowKey={(r) => r.id}
          columns={[
            {
              key: 'order',
              header: t(locale, 'colReference'),
              primary: true,
              render: (r) => {
                const order = typeof r.order === 'object' ? r.order : null
                return (
                  <span>
                    <span className="os-table__primary os-mono">
                      {order ? order.orderReference : `#${String(r.order)}`}
                    </span>
                    <span className="os-table__sub">
                      <time dateTime={r.createdAt}>{formatDateTime(r.createdAt, intl)}</time>
                    </span>
                  </span>
                )
              },
            },
            {
              key: 'status',
              header: t(locale, 'colStatus'),
              render: (r) => <EnumBadge domain="refundStatus" value={r.status} locale={locale} />,
            },
            {
              key: 'reason',
              header: t(locale, 'colReason'),
              render: (r) => r.reason || <span className="os-muted">—</span>,
            },
            {
              key: 'amount',
              header: t(locale, 'colAmount'),
              numeric: true,
              render: (r) => formatMinorAmount(r.amountMinor, r.currency, intl),
            },
            {
              key: 'actions',
              header: t(locale, 'colActions'),
              actions: true,
              render: (r) => (
                <div className="os-table-row-actions">
                  <ViewDetailsLink href={`/os/refunds/${r.id}`} locale={locale} />
                </div>
              ),
            },
          ]}
        />
      )}

      <Pagination
        locale={locale}
        basePath="/os/orders"
        page={page}
        totalPages={result.totalPages}
        totalDocs={result.totalDocs}
        query={{ tab: 'refunds', status: statusFilter }}
      />
    </div>
  )
}
