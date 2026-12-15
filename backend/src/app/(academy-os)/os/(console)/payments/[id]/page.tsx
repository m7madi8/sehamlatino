import { Lock } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import {
  buildPaymentTimeline,
  loadPaymentAuditTrail,
} from '@/academy-os/lib/commerce-os-queries'
import { requireAdminSession } from '@/academy-os/auth/session'
import { DataTable } from '@/academy-os/components/ui/DataTable'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { SectionPanel } from '@/academy-os/components/ui/SectionPanel'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t, type MessageKey } from '@/academy-os/i18n/messages'
import { formatDateTime, formatMinorAmount } from '@/academy-os/lib/format'
import { PAYMENTS_COLLECTION } from '@/lib/constants'

type Params = Promise<{ id: string }>

export default async function PaymentDetailPage({ params }: { params: Params }) {
  const paymentId = Number((await params).id)
  if (!Number.isFinite(paymentId)) notFound()

  const { payload, locale } = await requireAdminSession()
  const intl = intlLocale(locale)

  const payment = await payload
    .findByID({ collection: PAYMENTS_COLLECTION, id: paymentId, depth: 1, overrideAccess: true })
    .catch(() => null)
  if (!payment) notFound()

  const order = typeof payment.order === 'object' ? payment.order : null
  const orderId = order?.id ?? (typeof payment.order === 'number' ? payment.order : undefined)
  const student = order && typeof order.student === 'object' ? order.student : null

  const audit = await loadPaymentAuditTrail(payload, paymentId, orderId)
  const timeline = buildPaymentTimeline(payment, audit.docs)

  return (
    <>
      <PageHeader
        back={{ href: '/os/orders?tab=payments', label: t(locale, 'navPayments') }}
        title={
          <span className="os-mono">
            {payment.providerTransactionReference || `#${payment.id}`}
          </span>
        }
        meta={
          <>
            <EnumBadge domain="paymentRecordStatus" value={payment.status} locale={locale} />
            <EnumBadge domain="paymentVerification" value={payment.verificationStatus} locale={locale} />
            <span className="os-muted">{payment.provider}</span>
          </>
        }
      />

      <div className="os-stack">
        <p className="os-note">
          <Lock size={16} aria-hidden />
          <span>{t(locale, 'paymentReadOnlyNote')}</span>
        </p>

        <div className="os-ops">
          <aside className="os-ops__aside os-stack">
            <SectionPanel title={t(locale, 'paymentAmountTitle')} priority>
              <dl className="os-kv os-kv--stacked">
                <dt>{t(locale, 'colAmount')}</dt>
                <dd className="os-num">{formatMinorAmount(payment.amountMinor, payment.currency, intl)}</dd>
                <dt>{t(locale, 'colProvider')}</dt>
                <dd>{payment.provider}</dd>
                {payment.providerSessionReference ? (
                  <>
                    <dt>{t(locale, 'paymentSessionRef')}</dt>
                    <dd className="os-mono os-ltr">{payment.providerSessionReference}</dd>
                  </>
                ) : null}
                {payment.providerTransactionReference ? (
                  <>
                    <dt>{t(locale, 'paymentTxnRef')}</dt>
                    <dd className="os-mono os-ltr">{payment.providerTransactionReference}</dd>
                  </>
                ) : null}
              </dl>
            </SectionPanel>

            {order ? (
              <SectionPanel title={t(locale, 'paymentLinkedOrder')}>
                <p>
                  <Link href={`/os/orders/${order.id}`} className="os-table__primary os-mono">
                    {order.orderReference}
                  </Link>
                </p>
                <p className="os-cluster os-cluster--wrap">
                  <EnumBadge domain="orderStatus" value={order.orderStatus} locale={locale} />
                  <EnumBadge domain="paymentStatus" value={order.paymentStatus} locale={locale} />
                  <EnumBadge domain="fulfillmentStatus" value={order.fulfillmentStatus} locale={locale} />
                </p>
              </SectionPanel>
            ) : null}

            {student ? (
              <SectionPanel title={t(locale, 'orderCustomer')}>
                <Link href={`/os/students/${student.id}`} className="os-table__primary">
                  {[student.firstName, student.lastName].filter(Boolean).join(' ') || student.email}
                </Link>
                <p className="os-table__sub os-ltr">{student.email}</p>
              </SectionPanel>
            ) : null}
          </aside>

          <SectionPanel title={t(locale, 'paymentTimelineTitle')}>
            {timeline.length === 0 ? (
              <p className="os-muted">{t(locale, 'paymentTimelineEmpty')}</p>
            ) : (
              <ul className="os-feed os-feed--inset">
                {timeline.map((entry, index) => (
                  <li key={`${entry.at}-${index}`} className="os-feed__item">
                    <div className="os-feed__body">
                      <p className="os-feed__title">{t(locale, entry.labelKey as MessageKey)}</p>
                      <p className="os-feed__meta">
                        <time dateTime={entry.at}>{formatDateTime(entry.at, intl)}</time>
                        {entry.detail ? (
                          <>
                            {' · '}
                            <span className="os-mono os-ltr">{entry.detail}</span>
                          </>
                        ) : null}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </SectionPanel>
        </div>
      </div>
    </>
  )
}