import Link from 'next/link'
import { notFound } from 'next/navigation'

import { GiftVoucherOpsForm } from '@/academy-os/components/GiftVoucherOpsForm'
import { PageHeading } from '@/academy-os/components/PageHeading'
import { formatDateTime } from '@/academy-os/lib/format'
import { requireAdminSession } from '@/academy-os/auth/session'
import { GIFT_VOUCHERS_COLLECTION } from '@/lib/constants'

const MANUAL = new Set(['manual_private', 'manual_studio'])
const REVOCABLE = new Set(['issued', 'awaiting_scheduling'])

export default async function GiftVoucherDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const voucherId = Number(id)
  if (!Number.isFinite(voucherId)) notFound()

  const { payload, locale } = await requireAdminSession()
  const intlLocale = locale === 'ar' ? 'ar-IL' : 'en-US'

  let voucher
  try {
    voucher = await payload.findByID({
      collection: GIFT_VOUCHERS_COLLECTION,
      id: voucherId,
      depth: 1,
      overrideAccess: true,
    })
  } catch {
    notFound()
  }

  const product = typeof voucher.giftProduct === 'object' ? voucher.giftProduct : null
  const isManual = MANUAL.has(voucher.fulfillmentMode)
  const revocable = REVOCABLE.has(voucher.status)

  const scheduledLocal =
    voucher.serviceScheduledAt?.slice(0, 16).replace('T', ' ') ||
    (voucher.serviceScheduledAt ? new Date(voucher.serviceScheduledAt).toISOString().slice(0, 16) : '')

  return (
    <>
      <PageHeading
        title={
          locale === 'ar'
            ? `قسيمة ${voucher.codeSuffix}`
            : `Voucher ···${voucher.codeSuffix}`
        }
        actions={
          <Link href="/os/gifts" className="aos-btn aos-btn--ghost aos-btn--sm">
            ←
          </Link>
        }
      />
      <div className="aos-card aos-stack" style={{ marginBottom: '1rem' }}>
        <p>
          <strong>{locale === 'ar' ? 'المنتج' : 'Product'}:</strong>{' '}
          {product?.slug ?? String(voucher.giftProduct)}
        </p>
        <p>
          <strong>{locale === 'ar' ? 'الحالة' : 'Status'}:</strong> {voucher.status}
        </p>
        <p>
          <strong>{locale === 'ar' ? 'المستلم' : 'Recipient'}:</strong>{' '}
          {voucher.recipientName ? `${voucher.recipientName} · ` : ''}
          {voucher.recipientEmail}
        </p>
        <p>
          <strong>{locale === 'ar' ? 'صدرت' : 'Issued'}:</strong>{' '}
          {voucher.issuedAt ? formatDateTime(voucher.issuedAt, intlLocale) : '—'}
        </p>
        <p>
          <strong>{locale === 'ar' ? 'تنتهي' : 'Expires'}:</strong>{' '}
          {voucher.expiresAt ? formatDateTime(voucher.expiresAt, intlLocale) : '—'}
        </p>
      </div>

      <GiftVoucherOpsForm
        voucherId={voucher.id}
        isManual={isManual}
        revocable={revocable}
        locale={locale}
        initial={{
          coordinationStatus: voucher.coordinationStatus ?? 'pending',
          schedulingNotes: voucher.schedulingNotes || '',
          serviceScheduledAt: scheduledLocal,
        }}
      />
    </>
  )
}