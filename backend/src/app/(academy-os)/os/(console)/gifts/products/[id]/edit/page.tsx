import Link from 'next/link'
import { notFound } from 'next/navigation'

import { GiftProductEditForm } from '@/academy-os/components/GiftProductEditForm'
import { PageHeading } from '@/academy-os/components/PageHeading'
import { requireAdminSession } from '@/academy-os/auth/session'
import { GIFT_PRODUCTS_COLLECTION } from '@/lib/constants'

export default async function GiftProductEditPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const productId = Number(id)
  if (!Number.isFinite(productId)) notFound()

  const { payload, locale } = await requireAdminSession()

  let product
  try {
    product = await payload.findByID({
      collection: GIFT_PRODUCTS_COLLECTION,
      id: productId,
      depth: 0,
      overrideAccess: true,
    })
  } catch {
    notFound()
  }

  const [ar, en] = await Promise.all([
    payload.findByID({
      collection: GIFT_PRODUCTS_COLLECTION,
      id: productId,
      locale: 'ar',
      depth: 0,
      overrideAccess: true,
    }),
    payload.findByID({
      collection: GIFT_PRODUCTS_COLLECTION,
      id: productId,
      locale: 'en',
      depth: 0,
      overrideAccess: true,
    }),
  ])

  return (
    <>
      <PageHeading
        title={locale === 'ar' ? `تحرير ${product.slug}` : `Edit ${product.slug}`}
        actions={
          <Link href="/os/gifts/products" className="aos-btn aos-btn--ghost aos-btn--sm">
            ←
          </Link>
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