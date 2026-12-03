import Link from 'next/link'
import { notFound } from 'next/navigation'

import { requireAdminSession } from '@/academy-os/auth/session'
import { GiftVoucherOpsForm } from '@/academy-os/components/GiftVoucherOpsForm'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { SectionPanel } from '@/academy-os/components/ui/SectionPanel'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t, tf, type MessageKey } from '@/academy-os/i18n/messages'
import { formatDateTime } from '@/academy-os/lib/format'
import { GIFT_VOUCHERS_COLLECTION } from '@/lib/constants'

const MANUAL = new Set(['manual_private', 'manual_studio'])
const REVOCABLE = new Set(['issued', 'awaiting_scheduling'])

export default async function GiftVoucherDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const voucherId = Number(id)
  if (!Number.isFinite(voucherId)) notFound()

  const { payload, locale } = await requireAdminSession()
  const intl = intlLocale(locale)

  const voucher = await payload
    .findByID({ collection: GIFT_VOUCHERS_COLLECTION, id: voucherId, depth: 1, locale, overrideAccess: true })
    .catch(() => null)
  if (!voucher) notFound()

  const product = typeof voucher.giftProduct === 'object' ? voucher.giftProduct : null
  const order = typeof voucher.relatedOrder === 'object' ? voucher.relatedOrder : null
  const purchaser = typeof voucher.purchaser === 'object' ? voucher.purchaser : null

  const dates: { key: MessageKey; value?: string | null }[] = [
    { key: 'voucherIssuedAt', value: voucher.issuedAt },
    { key: 'voucherExpiresAt', value: voucher.expiresAt },
    { key: 'voucherRedeemedAt', value: voucher.redeemedAt },
    { key: 'orderFulfilledAt', value: voucher.fulfilledAt },
    { key: 'voucherRevokedAt', value: voucher.revokedAt },
  ]

  return (
    <>
      <PageHeader
        back={{ href: '/os/gifts', label: t(locale, 'navGifts') }}
        title={tf(locale, 'voucherTitle', { code: voucher.codeSuffix })}
        meta={
          <>
            <EnumBadge domain="giftVoucherStatus" value={voucher.status} locale={locale} />
            <EnumBadge domain="giftFulfillmentMode" value={voucher.fulfillmentMode} locale={locale} />
          </>
        }
      />

      <div className="os-grid-2 os-grid-main-side">
        <div className="os-stack">
          <SectionPanel title={t(locale, 'voucherDetails')}>
            <dl className="os-kv">
              <dt>{t(locale, 'voucherProduct')}</dt>
              <dd>{product?.title || product?.slug || String(voucher.giftProduct)}</dd>
              <dt>{t(locale, 'voucherRecipient')}</dt>
              <dd>
                {voucher.recipientName || voucher.recipientEmail ? (
                  <>
                    {voucher.recipientName ? <span>{voucher.recipientName}</span> : null}
                    {voucher.recipientEmail ? <span className="os-table__sub os-ltr">{voucher.recipientEmail}</span> : null}
                  </>
                ) : (
                  t(locale, 'notSet')
                )}
              </dd>
              <dt>{t(locale, 'voucherPurchaser')}</dt>
              <dd>
                {purchaser ? (
                  <Link href={`/os/students/${purchaser.id}`}>
                    {[purchaser.firstName, purchaser.lastName].filter(Boolean).join(' ') || purchaser.email}
                  </Link>
                ) : (
                  t(locale, 'notSet')
                )}
              </dd>
              <dt>{t(locale, 'voucherOrder')}</dt>
              <dd>
                {order ? (
                  <Link href={`/os/orders/${order.id}`} className="os-mono">
                    {order.orderReference}
                  </Link>
                ) : (
                  t(locale, 'notSet')
                )}
              </dd>
              {voucher.revocationReason ? (
                <>
                  <dt>{t(locale, 'fieldReason')}</dt>
                  <dd>{voucher.revocationReason}</dd>
                </>
              ) : null}
            </dl>
          </SectionPanel>

          <GiftVoucherOpsForm
            voucherId={voucher.id}
            isManual={MANUAL.has(voucher.fulfillmentMode)}
            revocable={REVOCABLE.has(voucher.status)}
            locale={locale}
            initial={{
              coordinationStatus: voucher.coordinationStatus ?? 'pending',
              schedulingNotes: voucher.schedulingNotes || '',
              serviceScheduledAt: voucher.serviceScheduledAt ?? null,
            }}
          />
        </div>

        <div className="os-stack">
          <SectionPanel title={t(locale, 'orderTimeline')}>
            <dl className="os-kv os-kv--compact">
              {dates
                .filter((d) => d.value)
                .map((d) => (
                  <div key={d.key} className="os-kv__row">
                    <dt>{t(locale, d.key)}</dt>
                    <dd>
                      <time dateTime={d.value!}>{formatDateTime(d.value!, intl)}</time>
                    </dd>
                  </div>
                ))}
            </dl>
          </SectionPanel>
        </div>
      </div>
    </>
  )
}
