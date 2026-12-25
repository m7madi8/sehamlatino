import { Package } from 'lucide-react'

import { requireAdminSession } from '@/academy-os/auth/session'
import { DataTable } from '@/academy-os/components/ui/DataTable'
import { ViewDetailsLink } from '@/academy-os/components/ui/ViewDetailsLink'
import { EmptyState } from '@/academy-os/components/ui/EmptyState'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { EnumBadge, StatusBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t } from '@/academy-os/i18n/messages'
import { formatMinorAmount } from '@/academy-os/lib/format'
import { GIFT_PRODUCTS_COLLECTION } from '@/lib/constants'

export default async function GiftProductsPage() {
  const { payload, locale } = await requireAdminSession()
  const intl = intlLocale(locale)
  const products = await payload.find({
    collection: GIFT_PRODUCTS_COLLECTION,
    sort: 'sortOrder',
    limit: 100,
    depth: 0,
    locale,
    overrideAccess: true,
  })
  type Product = (typeof products.docs)[number]

  return (
    <>
      <PageHeader
        back={{ href: '/os/gifts', label: t(locale, 'navGifts') }}
        title={t(locale, 'giftProducts')}
        description={t(locale, 'productsLead')}
      />

      {products.docs.length === 0 ? (
        <EmptyState icon={Package} title={t(locale, 'productsEmptyTitle')} text={t(locale, 'productsEmptyText')} />
      ) : (
        <DataTable<Product>
          caption={t(locale, 'giftProducts')}
          rows={products.docs}
          rowKey={(p) => p.id}
          columns={[
            {
              key: 'product',
              header: t(locale, 'colProduct'),
              primary: true,
              render: (p) => (
                <span>
                  <span className="os-table__primary">{p.title || p.slug}</span>
                  <span className="os-table__sub os-mono os-ltr">{p.slug}</span>
                </span>
              ),
            },
            {
              key: 'type',
              header: t(locale, 'colType'),
              render: (p) => <EnumBadge domain="giftType" value={p.giftType} locale={locale} />,
            },
            {
              key: 'status',
              header: t(locale, 'colStatus'),
              render: (p) => <EnumBadge domain="giftProductStatus" value={p.status} locale={locale} />,
            },
            {
              key: 'listing',
              header: t(locale, 'colListing'),
              render: (p) =>
                p.availability?.publicListing !== false ? (
                  <StatusBadge tone="info">{t(locale, 'listed')}</StatusBadge>
                ) : (
                  <StatusBadge tone="neutral">{t(locale, 'hidden')}</StatusBadge>
                ),
            },
            {
              key: 'prices',
              header: t(locale, 'colPrices'),
              render: (p) => {
                const rows = (p.pricing ?? []).filter((row) => row.amountMinor > 0)
                return rows.length ? (
                  <span className="os-num">
                    {rows.map((row) => formatMinorAmount(row.amountMinor, row.currency, intl)).join(' · ')}
                  </span>
                ) : (
                  <span className="os-muted">{t(locale, 'noPricesShown')}</span>
                )
              },
            },
            {
              key: 'actions',
              header: t(locale, 'colActions'),
              actions: true,
              render: (p) => (
                <div className="os-table-row-actions">
                  <ViewDetailsLink href={`/os/gifts/products/${p.id}/edit`} locale={locale} />
                </div>
              ),
            },
          ]}
        />
      )}
    </>
  )
}
