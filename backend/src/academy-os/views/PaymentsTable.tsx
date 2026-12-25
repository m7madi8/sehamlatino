import { CreditCard } from 'lucide-react'
import Link from 'next/link'
import type { Payload, Where } from 'payload'

import { DataTable } from '@/academy-os/components/ui/DataTable'
import { ViewDetailsLink } from '@/academy-os/components/ui/ViewDetailsLink'
import { EmptyState } from '@/academy-os/components/ui/EmptyState'
import { countActive, FilterBar, SelectFilter } from '@/academy-os/components/ui/FilterBar'
import { Pagination } from '@/academy-os/components/ui/Pagination'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t, type OsLocale } from '@/academy-os/i18n/messages'
import { formatDateTime, formatMinorAmount } from '@/academy-os/lib/format'
import { ordersHref } from '@/academy-os/lib/os-routes'
import { parsePageParam } from '@/academy-os/lib/pagination'
import { statusOptions } from '@/academy-os/lib/status-labels'
import { ORDERS_COLLECTION, PAYMENTS_COLLECTION } from '@/lib/constants'
import { PAYMENT_RECORD_STATUSES } from '@/lib/commerce-constants'

const LIMIT = 25
const VERIFICATION = ['unverified', 'verified', 'failed']

type Props = {
  payload: Payload
  locale: OsLocale
  sp: { page?: string; verification?: string; status?: string; q?: string }
}

export async function PaymentsTable({ payload, locale, sp }: Props) {
  const page = parsePageParam(sp.page)
  const intl = intlLocale(locale)
  const verification = sp.verification && VERIFICATION.includes(sp.verification) ? sp.verification : undefined
  const recordStatus =
    sp.status && (PAYMENT_RECORD_STATUSES as readonly string[]).includes(sp.status) ? sp.status : undefined
  const q = sp.q?.trim() ?? ''

  const clauses: Where[] = []
  if (verification) clauses.push({ verificationStatus: { equals: verification } })
  if (recordStatus) clauses.push({ status: { equals: recordStatus } })

  if (q) {
    const or: Where[] = [{ providerTransactionReference: { contains: q } }]
    const orderRef = q.toUpperCase()
    if (orderRef.startsWith('SEA-')) {
      const orders = await payload.find({
        collection: ORDERS_COLLECTION,
        where: { orderReference: { equals: orderRef } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
      if (orders.docs[0]) or.push({ order: { equals: orders.docs[0].id } })
    }
    clauses.push({ or })
  }

  const where: Where = clauses.length > 0 ? { and: clauses } : {}

  const result = await payload.find({
    collection: PAYMENTS_COLLECTION,
    where,
    limit: LIMIT,
    page,
    sort: '-createdAt',
    depth: 2,
    overrideAccess: true,
  })
  type Row = (typeof result.docs)[number]
  const activeFilters = countActive([verification, recordStatus, q])
  const clearHref = ordersHref('payments')

  return (
    <div className="os-stack">
      <FilterBar
        locale={locale}
        action="/os/orders"
        label={t(locale, 'navPayments')}
        activeCount={activeFilters}
        hasRecords={result.totalDocs > 0}
        hiddenFields={{ tab: 'payments' }}
      >
        <div className="os-field">
          <label className="os-field__label" htmlFor="payments-q">
            {t(locale, 'search')}
          </label>
          <input
            id="payments-q"
            name="q"
            type="search"
            defaultValue={q}
            placeholder={t(locale, 'paymentsSearchPlaceholder')}
            className="os-input"
          />
        </div>
        <SelectFilter
          id="payments-verification"
          name="verification"
          label={t(locale, 'colVerification')}
          value={verification}
          allLabel={t(locale, 'allStatuses')}
          options={statusOptions('paymentVerification', locale)}
        />
        <SelectFilter
          id="payments-status"
          name="status"
          label={t(locale, 'colStatus')}
          value={recordStatus}
          allLabel={t(locale, 'allStatuses')}
          options={statusOptions('paymentRecordStatus', locale)}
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
          <EmptyState icon={CreditCard} title={t(locale, 'paymentsEmptyTitle')} text={t(locale, 'paymentsEmptyText')} />
        )
      ) : (
        <DataTable<Row>
          caption={t(locale, 'navPayments')}
          rows={result.docs}
          rowKey={(p) => p.id}
          columns={[
            {
              key: 'payment',
              header: t(locale, 'colReference'),
              primary: true,
              render: (p) => (
                <span>
                  <span className="os-table__primary os-mono">
                    {p.providerTransactionReference || `#${p.id}`}
                  </span>
                  <span className="os-table__sub">
                    <time dateTime={p.createdAt}>{formatDateTime(p.createdAt, intl)}</time>
                  </span>
                </span>
              ),
            },
            {
              key: 'order',
              header: t(locale, 'navOrders'),
              render: (p) => {
                const order = typeof p.order === 'object' ? p.order : null
                return order ? (
                  <Link href={`/os/orders/${order.id}`} className="os-mono">
                    {order.orderReference}
                  </Link>
                ) : (
                  <span className="os-muted">—</span>
                )
              },
            },
            {
              key: 'customer',
              header: t(locale, 'colCustomer'),
              render: (p) => {
                const order = typeof p.order === 'object' ? p.order : null
                const student = order && typeof order.student === 'object' ? order.student : null
                if (!student) return <span className="os-muted">—</span>
                return (
                  <Link href={`/os/students/${student.id}`}>
                    {[student.firstName, student.lastName].filter(Boolean).join(' ') || student.email}
                  </Link>
                )
              },
            },
            {
              key: 'provider',
              header: t(locale, 'colProvider'),
              render: (p) => p.provider,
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
            {
              key: 'actions',
              header: t(locale, 'colActions'),
              actions: true,
              render: (p) => (
                <div className="os-table-row-actions">
                  <ViewDetailsLink href={`/os/payments/${p.id}`} locale={locale} />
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
        query={{ tab: 'payments', verification, status: recordStatus, q: q || undefined }}
      />
    </div>
  )
}
