import Link from 'next/link'

import { requireAdminSession } from '@/academy-os/auth/session'
import { PageHeading } from '@/academy-os/components/PageHeading'
import { GIFT_PRODUCTS_COLLECTION } from '@/lib/constants'
import { t } from '@/academy-os/i18n/messages'

export default async function GiftProductsPage() {
  const { payload, locale } = await requireAdminSession()
  const products = await payload.find({
    collection: GIFT_PRODUCTS_COLLECTION,
    sort: 'sortOrder',
    limit: 50,
    depth: 0,
    overrideAccess: true,
  })

  return (
    <>
      <PageHeading
        title={locale === 'ar' ? 'منتجات الهدايا' : 'Gift products'}
        actions={
          <Link href="/os/gifts" className="aos-btn aos-btn--ghost aos-btn--sm">
            ←
          </Link>
        }
      />
      <div className="aos-table-wrap">
        <table className="aos-table">
          <thead>
            <tr>
              <th>slug</th>
              <th>{locale === 'ar' ? 'النوع' : 'Type'}</th>
              <th>{locale === 'ar' ? 'الحالة' : 'Status'}</th>
              <th>{locale === 'ar' ? 'الاستعداد' : 'Ready'}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {products.docs.map((p) => (
              <tr key={p.id}>
                <td dir="ltr">{p.slug}</td>
                <td>{p.giftType}</td>
                <td>{p.status}</td>
                <td>{p.availability?.commercialReady ? t(locale, 'active') : t(locale, 'pending')}</td>
                <td>
                  <Link href={`/os/gifts/products/${p.id}/edit`} className="aos-btn aos-btn--ghost aos-btn--sm">
                    {locale === 'ar' ? 'تحرير' : 'Edit'}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}