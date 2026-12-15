import { Info } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { requireAdminSession } from '@/academy-os/auth/session'
import { RefundReviewForm } from '@/academy-os/components/RefundReviewForm'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { SectionPanel } from '@/academy-os/components/ui/SectionPanel'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t } from '@/academy-os/i18n/messages'
import { formatDateTime, formatMinorAmount } from '@/academy-os/lib/format'
import { REFUNDS_COLLECTION } from '@/lib/constants'

type Params = Promise<{ id: string }>

export default async function RefundDetailPage({ params }: { params: Params }) {
  const refundId = Number((await params).id)
  if (!Number.isFinite(refundId)) notFound()

  const { payload, locale } = await requireAdminSession()
  const intl = intlLocale(locale)

  const refund = await payload
    .findByID({ collection: REFUNDS_COLLECTION, id: refundId, depth: 1, overrideAccess: true })
    .catch(() => null)
  if (!refund) notFound()

  const order = typeof refund.order === 'object' ? refund.order : null

  return (
    <>
      <PageHeader
        back={{ href: '/os/orders?tab=refunds', label: t(locale, 'navRefunds') }}
        title={t(locale, 'refundDetailTitle')}
        meta={<EnumBadge domain="refundStatus" value={refund.status} locale={locale} />}
      />

      <div className="os-stack">
        <p className="os-note">
          <Info size={16} aria-hidden />
          <span>{t(locale, 'refundsHypNote')}</span>
        </p>

        <div className="os-ops">
          <aside className="os-ops__aside">
            <SectionPanel title={t(locale, 'colActions')} priority>
              <RefundReviewForm locale={locale} refundId={refund.id} status={refund.status} />
            </SectionPanel>
          </aside>
          <SectionPanel title={t(locale, 'colAmount')}>
            <dl className="os-kv os-kv--compact">
              <dt>{t(locale, 'colAmount')}</dt>
              <dd className="os-num">{formatMinorAmount(refund.amountMinor, refund.currency, intl)}</dd>
              <dt>{t(locale, 'colReference')}</dt>
              <dd>
                {order ? (
                  <Link href={`/os/orders/${order.id}`} className="os-mono">
                    {order.orderReference}
                  </Link>
                ) : (
                  '—'
                )}
              </dd>
              <dt>{t(locale, 'colReason')}</dt>
              <dd>{refund.reason || '—'}</dd>
              <dt>{t(locale, 'colStatus')}</dt>
              <dd>
                <EnumBadge domain="refundStatus" value={refund.status} locale={locale} />
              </dd>
              <dt>{t(locale, 'orderCreatedAt')}</dt>
              <dd>
                <time dateTime={refund.createdAt}>{formatDateTime(refund.createdAt, intl)}</time>
              </dd>
              {refund.providerRefundReference ? (
                <>
                  <dt>{t(locale, 'paymentTxnRef')}</dt>
                  <dd className="os-mono">{refund.providerRefundReference}</dd>
                </>
              ) : null}
            </dl>
          </SectionPanel>
        </div>
      </div>
    </>
  )
}