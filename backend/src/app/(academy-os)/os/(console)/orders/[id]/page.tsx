import Link from 'next/link'
import { notFound } from 'next/navigation'

import { requireAdminSession } from '@/academy-os/auth/session'
import { PageHeading } from '@/academy-os/components/PageHeading'
import { StatusBadge } from '@/academy-os/components/StatusBadge'
import { formatDateTime, formatMinorAmount } from '@/academy-os/lib/format'
import { t } from '@/academy-os/i18n/messages'
import { ORDERS_COLLECTION } from '@/lib/constants'

type Params = Promise<{ id: string }>

export default async function OrderDetailPage({ params }: { params: Params }) {
  const orderId = Number((await params).id)
  if (!Number.isFinite(orderId)) notFound()

  const { payload, locale } = await requireAdminSession()
  const intlLocale = locale === 'ar' ? 'ar-IL' : 'en-US'

  const order = await payload
    .findByID({ collection: ORDERS_COLLECTION, id: orderId, depth: 2, overrideAccess: true })
    .catch(() => null)
  if (!order) notFound()

  const student = typeof order.student === 'object' ? order.student : null

  return (
    <>
      <PageHeading
        title={order.orderReference}
        actions={
          <Link href="/os/orders" className="aos-btn aos-btn--ghost aos-btn--sm">
            ←
          </Link>
        }
      />
      <section className="aos-card">
        <p>
          {formatMinorAmount(order.totalMinor, order.currency, intlLocale)}
        </p>
        <p>
          <StatusBadge>{order.orderStatus}</StatusBadge> <StatusBadge tone="warn">{order.paymentStatus}</StatusBadge>{' '}
          <StatusBadge tone="muted">{order.fulfillmentStatus}</StatusBadge>
        </p>
        <p style={{ color: 'var(--aos-muted)', fontSize: '0.88rem' }}>
          {locale === 'ar' ? 'سجلات الطلب للقراءة فقط — لا تعديل تجاري من الواجهة.' : 'Order records are read-only in Academy OS.'}
        </p>
        <p>
          {t(locale, 'navStudents')}: {student?.email ?? String(order.student)}
        </p>
        <p>{formatDateTime(order.createdAt, intlLocale)}</p>
      </section>
      <section className="aos-card">
        <h2 className="aos-h1" style={{ fontSize: '1rem' }}>
          {locale === 'ar' ? 'المنتجات' : 'Line items'}
        </h2>
        <ul>
          {order.items?.map((item, idx) => (
            <li key={idx}>
              {item.titleSnapshot} — {formatMinorAmount(item.lineTotalMinor, item.currency, intlLocale)}
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}