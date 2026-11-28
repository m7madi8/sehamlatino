import Link from 'next/link'

import { requireAdminSession } from '@/academy-os/auth/session'
import { PageHeading } from '@/academy-os/components/PageHeading'
import { EmptyState } from '@/academy-os/components/EmptyState'
import { formatDateTime } from '@/academy-os/lib/format'
import { t } from '@/academy-os/i18n/messages'
import {
  GIFT_PRODUCTS_COLLECTION,
  GIFT_VOUCHERS_COLLECTION,
  NOTIFICATION_OUTBOX_COLLECTION,
} from '@/lib/constants'

export default async function GiftsConsolePage() {
  const { payload, locale } = await requireAdminSession()
  const intlLocale = locale === 'ar' ? 'ar-IL' : 'en-US'

  const [products, vouchers, notifications] = await Promise.all([
    payload.count({ collection: GIFT_PRODUCTS_COLLECTION, overrideAccess: true }),
    payload.find({
      collection: GIFT_VOUCHERS_COLLECTION,
      sort: '-createdAt',
      limit: 12,
      depth: 1,
      overrideAccess: true,
    }),
    payload.find({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      sort: '-createdAt',
      limit: 8,
      depth: 0,
      overrideAccess: true,
    }),
  ])

  return (
    <>
      <PageHeading
        title={t(locale, 'navGifts')}
        lead={
          locale === 'ar'
            ? 'منتجات الهدايا، القسائم، والإشعارات — من قاعدة البيانات فقط.'
            : 'Gift products, vouchers, and notifications — database-backed only.'
        }
        actions={
          <Link href="/os/gifts/products" className="aos-btn aos-btn--sm">
            {locale === 'ar' ? 'المنتجات' : 'Products'}
          </Link>
        }
      />
      <div className="aos-kpi-grid">
        <article className="aos-card aos-kpi">
          <p className="aos-kpi-label">{locale === 'ar' ? 'منتجات' : 'Products'}</p>
          <p className="aos-kpi-value">{products.totalDocs}</p>
        </article>
        <article className="aos-card aos-kpi">
          <p className="aos-kpi-label">{locale === 'ar' ? 'قسائم' : 'Vouchers'}</p>
          <p className="aos-kpi-value">{vouchers.totalDocs}</p>
        </article>
      </div>

      <section className="aos-card" style={{ marginTop: '1rem' }}>
        <h2 className="aos-h1" style={{ fontSize: '1.05rem' }}>
          {locale === 'ar' ? 'آخر القسائم' : 'Recent vouchers'}
        </h2>
        {!vouchers.docs.length ? (
          <EmptyState message={t(locale, 'empty')} />
        ) : (
          <div className="aos-table-wrap">
            <table className="aos-table">
              <thead>
                <tr>
                  <th>{locale === 'ar' ? 'المنتج' : 'Product'}</th>
                  <th>{locale === 'ar' ? 'الحالة' : 'Status'}</th>
                  <th>{locale === 'ar' ? 'الرمز' : 'Suffix'}</th>
                  <th>{locale === 'ar' ? 'تاريخ الإصدار' : 'Issued'}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {vouchers.docs.map((v) => {
                  const product = typeof v.giftProduct === 'object' ? v.giftProduct : null
                  return (
                    <tr key={v.id}>
                      <td>{product?.slug ?? String(v.giftProduct)}</td>
                      <td>{v.status}</td>
                      <td dir="ltr">{v.codeSuffix}</td>
                      <td>{v.issuedAt ? formatDateTime(v.issuedAt, intlLocale) : '—'}</td>
                      <td>
                        <Link href={`/os/gifts/vouchers/${v.id}`} className="aos-btn aos-btn--ghost aos-btn--sm">
                          {locale === 'ar' ? 'عرض' : 'View'}
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="aos-card" style={{ marginTop: '1rem' }}>
        <h2 className="aos-h1" style={{ fontSize: '1.05rem' }}>
          {locale === 'ar' ? 'مركز الاتصالات' : 'Communications'}
        </h2>
        <div className="aos-table-wrap">
          <table className="aos-table">
            <thead>
              <tr>
                <th>{locale === 'ar' ? 'النوع' : 'Type'}</th>
                <th>{locale === 'ar' ? 'الحالة' : 'Status'}</th>
                <th>{locale === 'ar' ? 'المستلم' : 'Recipient'}</th>
              </tr>
            </thead>
            <tbody>
              {notifications.docs.map((n) => (
                <tr key={n.id}>
                  <td>{n.notificationType}</td>
                  <td>{n.status}</td>
                  <td dir="ltr">{n.recipient}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}