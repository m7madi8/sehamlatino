import { notFound } from 'next/navigation'

import { requireAdminSession } from '@/academy-os/auth/session'
import { GiftProductEditForm } from '@/academy-os/components/GiftProductEditForm'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { t } from '@/academy-os/i18n/messages'
import { GIFT_PRODUCTS_COLLECTION } from '@/lib/constants'

export default async function GiftProductEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const productId = Number(id)
  if (!Number.isFinite(productId)) notFound()

  const { payload, locale } = await requireAdminSession()

  const [ar, en] = await Promise.all([
    payload
      .findByID({ collection: GIFT_PRODUCTS_COLLECTION, id: productId, locale: 'ar', depth: 0, overrideAccess: true })
      .catch(() => null),
    payload
      .findByID({ collection: GIFT_PRODUCTS_COLLECTION, id: productId, locale: 'en', depth: 0, overrideAccess: true })
      .catch(() => null),
  ])
  if (!ar || !en) notFound()
  const product = locale === 'en' ? en : ar

  return (
    <>
      <PageHeader
        back={{ href: '/os/gifts/products', label: t(locale, 'giftProducts') }}
        title={product.title || product.slug}
        meta={
          <>
            <EnumBadge domain="giftProductStatus" value={product.status} locale={locale} />
            <EnumBadge domain="giftType" value={product.giftType} locale={locale} />
            <span className="os-muted os-mono os-ltr">{product.slug}</span>
          </>
        }
      />
      <GiftProductEditForm
        productId={product.id}
        locale={locale}
        initial={{
          status: product.status,
          sortOrder: product.sortOrder ?? 10,
          commercialReady: Boolean(product.availability?.commercialReady),
          publicListing: product.availability?.publicListing !== false,
          titleAr: typeof ar.title === 'string' ? ar.title : '',
          titleEn: typeof en.title === 'string' ? en.title : '',
          descriptionAr: typeof ar.description === 'string' ? ar.description : '',
          descriptionEn: typeof en.description === 'string' ? en.description : '',
        }}
      />
    </>
  )
}
