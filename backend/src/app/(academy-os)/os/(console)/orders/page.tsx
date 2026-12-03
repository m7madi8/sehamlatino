import { ReceiptText } from 'lucide-react'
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
import { DISPLAY_CURRENCIES } from '@/lib/catalog-currency'
import { ORDERS_COLLECTION } from '@/lib/constants'

const LIMIT = 25
const ORDER_STATUSES = ['pending', 'confirmed', 'cancelled', 'expired']
const PAYMENT_STATUSES = ['unpaid', 'processing', 'paid', 'failed', 'refunded', 'partially_refunded']

type SearchParams = Promise<{ page?: string; orderStatus?: string; paymentStatus?: string; currency?: string }>

export default async function OrdersPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { payload, locale } = await requireAdminSession()
  const page = parsePageParam(sp.page)
  const intl = intlLocale(locale)
  const orderStatus = sp.orderStatus && ORDER_STATUSES.includes(sp.orderStatus) ? sp.orderStatus : undefined
  const paymentStatus = sp.paymentStatus && PAYMENT_STATUSES.includes(sp.paymentStatus) ? sp.paymentStatus : undefined
  const currency =
    sp.currency && (DISPLAY_CURRENCIES as readonly string[]).includes(sp.currency) ? sp.currency : undefined

  const where: Where = {}
  if (orderStatus) where.orderStatus = { equals: orderStatus }
  if (paymentStatus) where.paymentStatus = { equals: paymentStatus }
  if (currency) where.currency = { equals: currency }

  const result = await payload.find({
    collection: ORDERS_COLLECTION,
    where,
    limit: LIMIT,
    page,
    sort: '-createdAt',
    depth: 1,
    overrideAccess: true,
  })
  type Order = (typeof result.docs)[number]
  const activeFilters = countActive([orderStatus, paymentStatus, currency])

  return (
    <>
      <PageHeader title={t(locale, 'navOrders')} description={t(locale, 'ordersLead')} />

      <div className="os-stack">
        <FilterBar locale={locale} action="/os/orders" label={t(locale, 'navOrders')} activeCount={activeFilters} hasRecords={result.totalDocs > 0}>
          <SelectFilter
            id="orders-status"
            name="orderStatus"
            label={t(locale, 'fieldOrderStatus')}
            value={orderStatus}
            allLabel={t(locale, 'allStatuses')}
            options={statusOptions('orderStatus', locale)}
          />
          <SelectFilter
            id="orders-payment"
            name="paymentStatus"
            label={t(locale, 'colPaymentStatus')}
            value={paymentStatus}
            allLabel={t(locale, 'allStatuses')}
            options={statusOptions('paymentStatus', locale)}
          />
          <SelectFilter
            id="orders-currency"
            name="currency"
            label={t(locale, 'fieldCurrency')}
            value={currency}
            allLabel={t(locale, 'allCurrencies')}
            options={DISPLAY_CURRENCIES.map((c) => ({ value: c, label: c }))}
          />
        </FilterBar>

        {result.docs.length === 0 ? (
          activeFilters > 0 ? (
            <EmptyState
              title={t(locale, 'noResultsTitle')}
              text={t(locale, 'noResultsText')}
              action={{ href: '/os/orders', label: t(locale, 'clearFilters') }}
            />
          ) : (
            <EmptyState icon={ReceiptText} title={t(locale, 'ordersEmptyTitle')} text={t(locale, 'ordersEmptyText')} />
          )
        ) : (
          <DataTable<Order>
            caption={t(locale, 'navOrders')}
            rows={result.docs}
            rowKey={(o) => o.id}
            columns={[
              {
                key: 'ref',
                header: t(locale, 'colReference'),
                primary: true,
                render: (o) => (
                  <span>
                    <Link href={`/os/orders/${o.id}`} className="os-table__primary os-mono">
                      {o.orderReference}
                    </Link>
                    <span className="os-table__sub">
                      <time dateTime={o.createdAt}>{formatDateTime(o.createdAt, intl)}</time>
                    </span>
                  </span>
                ),
              },
              {
                key: 'customer',
                header: t(locale, 'colCustomer'),
                render: (o) => {
                  const s = typeof o.student === 'object' ? o.student : null
                  if (!s) return <span className="os-muted">—</span>
                  const name = [s.firstName, s.lastName].filter(Boolean).join(' ')
                  return (
                    <span>
                      <Link href={`/os/students/${s.id}`}>{name || s.email}</Link>
                      {name ? <span className="os-table__sub os-ltr">{s.email}</span> : null}
                    </span>
                  )
                },
              },
              {
                key: 'order',
                header: t(locale, 'colOrderStatus'),
                render: (o) => <EnumBadge domain="orderStatus" value={o.orderStatus} locale={locale} />,
              },
              {
                key: 'payment',
                header: t(locale, 'colPaymentStatus'),
                render: (o) => <EnumBadge domain="paymentStatus" value={o.paymentStatus} locale={locale} />,
              },
              {
                key: 'amount',
                header: t(locale, 'colAmount'),
                numeric: true,
                render: (o) => formatMinorAmount(o.totalMinor, o.currency, intl),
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
          query={{ orderStatus, paymentStatus, currency }}
        />
      </div>
    </>
  )
}
