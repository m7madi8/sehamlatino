import { Undo2 } from 'lucide-react'
import Link from 'next/link'

import { requireAdminSession } from '@/academy-os/auth/session'
import { DataTable } from '@/academy-os/components/ui/DataTable'
import { EmptyState } from '@/academy-os/components/ui/EmptyState'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { Pagination } from '@/academy-os/components/ui/Pagination'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t } from '@/academy-os/i18n/messages'
import { formatDateTime, formatMinorAmount } from '@/academy-os/lib/format'
import { parsePageParam } from '@/academy-os/lib/pagination'
import { REFUNDS_COLLECTION } from '@/lib/constants'

const LIMIT = 25

type SearchParams = Promise<{ page?: string }>

export default async function RefundsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { payload, locale } = await requireAdminSession()
  const page = parsePageParam(sp.page)
  const intl = intlLocale(locale)

  const result = await payload.find({
    collection: REFUNDS_COLLECTION,
    limit: LIMIT,
    page,
    sort: '-createdAt',
    depth: 1,
    overrideAccess: true,
  })
  type Row = (typeof result.docs)[number]

  return (
    <>
      <PageHeader title={t(locale, 'navRefunds')} description={t(locale, 'refundsLead')} />

      <div className="os-stack">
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
                      {order ? (
                        <Link href={`/os/orders/${order.id}`} className="os-table__primary os-mono">
                          {order.orderReference}
                        </Link>
                      ) : (
                        <span className="os-table__primary os-mono">#{String(r.order)}</span>
                      )}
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
            ]}
          />
        )}

        <Pagination
          locale={locale}
          basePath="/os/refunds"
          page={page}
          totalPages={result.totalPages}
          totalDocs={result.totalDocs}
        />
      </div>
    </>
  )
}
