import Link from 'next/link'

import { requireAdminSession } from '@/academy-os/auth/session'
import { EmptyState } from '@/academy-os/components/EmptyState'
import { ListPagination } from '@/academy-os/components/ListPagination'
import { PageHeading } from '@/academy-os/components/PageHeading'
import { StatusBadge } from '@/academy-os/components/StatusBadge'
import { formatDateTime, formatMinorAmount } from '@/academy-os/lib/format'
import { parsePageParam } from '@/academy-os/lib/pagination'
import { t } from '@/academy-os/i18n/messages'
import { ORDERS_COLLECTION } from '@/lib/constants'
import type { Where } from 'payload'

const LIMIT = 25

type SearchParams = Promise<{ page?: string; orderStatus?: string; currency?: string }>

export default async function OrdersPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { payload, locale } = await requireAdminSession()
  const page = parsePageParam(sp.page)
  const intlLocale = locale === 'ar' ? 'ar-IL' : 'en-US'

  const where: Where = {}
  if (sp.orderStatus) where.orderStatus = { equals: sp.orderStatus }
  if (sp.currency) where.currency = { equals: sp.currency }

  const result = await payload.find({
    collection: ORDERS_COLLECTION,
    where,
    limit: LIMIT,
    page,
    sort: '-createdAt',
    depth: 1,
    overrideAccess: true,
  })

  return (
    <>
      <PageHeading title={t(locale, 'navOrders')} />
      <form method="get" className="aos-card" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <select name="orderStatus" defaultValue={sp.orderStatus ?? ''}>
          <option value="">{locale === 'ar' ? 'كل الحالات' : 'All statuses'}</option>
          <option value="pending">{t(locale, 'pending')}</option>
          <option value="confirmed">{locale === 'ar' ? 'مؤكد' : 'Confirmed'}</option>
          <option value="cancelled">{locale === 'ar' ? 'ملغى' : 'Cancelled'}</option>
        </select>
        <select name="currency" defaultValue={sp.currency ?? ''}>
          <option value="">Currency</option>
          <option value="ILS">ILS</option>
          <option value="USD">USD</option>
          <option value="EUR">EUR</option>
        </select>
        <button type="submit" className="aos-btn aos-btn--sm">
          {t(locale, 'filter')}
        </button>
      </form>
      {result.docs.length === 0 ? (
        <EmptyState message={t(locale, 'empty')} />
      ) : (
        <div className="aos-table-wrap">
          <table className="aos-table">
            <thead>
              <tr>
                <th>{locale === 'ar' ? 'المرجع' : 'Reference'}</th>
                <th>{t(locale, 'navStudents')}</th>
                <th>{locale === 'ar' ? 'المبلغ' : 'Amount'}</th>
                <th>{locale === 'ar' ? 'الطلب' : 'Order'}</th>
                <th>{locale === 'ar' ? 'الدفع' : 'Payment'}</th>
                <th>{locale === 'ar' ? 'التاريخ' : 'Date'}</th>
              </tr>
            </thead>
            <tbody>
              {result.docs.map((o) => {
                const student = typeof o.student === 'object' ? o.student : null
                return (
                  <tr key={o.id}>
                    <td>
                      <Link href={`/os/orders/${o.id}`}>{o.orderReference}</Link>
                    </td>
                    <td>{student?.email ?? String(o.student)}</td>
                    <td>{formatMinorAmount(o.totalMinor, o.currency, intlLocale)}</td>
                    <td>
                      <StatusBadge>{o.orderStatus}</StatusBadge>
                    </td>
                    <td>
                      <StatusBadge tone={o.paymentStatus === 'paid' ? 'ok' : 'warn'}>{o.paymentStatus}</StatusBadge>
                    </td>
                    <td>{formatDateTime(o.createdAt, intlLocale)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <ListPagination
        basePath="/os/orders"
        page={page}
        totalPages={result.totalPages}
        query={{ orderStatus: sp.orderStatus, currency: sp.currency }}
      />
    </>
  )
}