import { CreditCard } from 'lucide-react'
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
import { formatDateTime, formatMinorAmount } from '@/academy-os/lib/format'
import { parsePageParam } from '@/academy-os/lib/pagination'
import { statusOptions } from '@/academy-os/lib/status-labels'
import { PAYMENTS_COLLECTION } from '@/lib/constants'

const LIMIT = 25
const VERIFICATION = ['unverified', 'verified', 'failed']

type SearchParams = Promise<{ page?: string; verification?: string }>

export default async function PaymentsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { payload, locale } = await requireAdminSession()
  const page = parsePageParam(sp.page)
  const intl = intlLocale(locale)
  const verification = sp.verification && VERIFICATION.includes(sp.verification) ? sp.verification : undefined

  const where: Where = {}
  if (verification) where.verificationStatus = { equals: verification }

  const result = await payload.find({
    collection: PAYMENTS_COLLECTION,
    where,
    limit: LIMIT,
    page,
    sort: '-createdAt',
    depth: 1,
    overrideAccess: true,
  })
  type Row = (typeof result.docs)[number]
  const activeFilters = countActive([verification])

  return (
    <>
      <PageHeader title={t(locale, 'navPayments')} description={t(locale, 'paymentsLead')} />

      <div className="os-stack">
        <FilterBar locale={locale} action="/os/payments" label={t(locale, 'navPayments')} activeCount={activeFilters} hasRecords={result.totalDocs > 0}>
          <SelectFilter
            id="payments-verification"
            name="verification"
            label={t(locale, 'colVerification')}
            value={verification}
            allLabel={t(locale, 'allStatuses')}
            options={statusOptions('paymentVerification', locale)}
          />
        </FilterBar>

        {result.docs.length === 0 ? (
          activeFilters > 0 ? (
            <EmptyState
              title={t(locale, 'noResultsTitle')}
              text={t(locale, 'noResultsText')}
              action={{ href: '/os/payments', label: t(locale, 'clearFilters') }}
            />
          ) : (
            <EmptyState icon={CreditCard} title={t(locale, 'paymentsEmptyTitle')} text={t(locale, 'paymentsEmptyText')} />
          )
        ) : (
          <DataTable<Row>
            caption={t(locale, 'navPayments')}
            rows={result.docs}
            rowKey={(p) => p.id}
            columns={[
              {
                key: 'order',
                header: t(locale, 'colReference'),
                primary: true,
                render: (p) => {
                  const order = typeof p.order === 'object' ? p.order : null
                  return (
                    <span>
                      {order ? (
                        <Link href={`/os/orders/${order.id}`} className="os-table__primary os-mono">
                          {order.orderReference}
                        </Link>
                      ) : (
                        <span className="os-table__primary os-mono">#{String(p.order)}</span>
                      )}
                      <span className="os-table__sub">
                        <time dateTime={p.createdAt}>{formatDateTime(p.createdAt, intl)}</time>
                      </span>
                    </span>
                  )
                },
              },
              {
                key: 'provider',
                header: t(locale, 'colProvider'),
                render: (p) => (
                  <span>
                    {p.provider}
                    {p.providerTransactionReference ? (
                      <span className="os-table__sub os-mono os-ltr">{p.providerTransactionReference}</span>
                    ) : null}
                  </span>
                ),
              },
              {
                key: 'status',
                header: t(locale, 'colStatus'),
                render: (p) => <EnumBadge domain="paymentRecordStatus" value={p.status} locale={locale} />,
              },
              {
                key: 'verification',
                header: t(locale, 'colVerification'),
                render: (p) => <EnumBadge domain="paymentVerification" value={p.verificationStatus} locale={locale} />,
              },
              {
                key: 'amount',
                header: t(locale, 'colAmount'),
                numeric: true,
                render: (p) => formatMinorAmount(p.amountMinor, p.currency, intl),
              },
            ]}
          />
        )}

        <Pagination
          locale={locale}
          basePath="/os/payments"
          page={page}
          totalPages={result.totalPages}
          totalDocs={result.totalDocs}
          query={{ verification }}
        />
      </div>
    </>
  )
}
