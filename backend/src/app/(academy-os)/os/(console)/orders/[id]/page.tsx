import { Lock } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { requireAdminSession } from '@/academy-os/auth/session'
import { DataTable } from '@/academy-os/components/ui/DataTable'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { SectionPanel } from '@/academy-os/components/ui/SectionPanel'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t, type MessageKey } from '@/academy-os/i18n/messages'
import { formatDateTime, formatMinorAmount } from '@/academy-os/lib/format'
import {
  loadOrderInvoice,
  loadOrderNotifications,
  loadPurchaseEnrollment,
} from '@/academy-os/lib/commerce-os-queries'
import { ORDERS_COLLECTION } from '@/lib/constants'

type Params = Promise<{ id: string }>

export default async function OrderDetailPage({ params }: { params: Params }) {
  const orderId = Number((await params).id)
  if (!Number.isFinite(orderId)) notFound()

  const { payload, locale } = await requireAdminSession()
  const intl = intlLocale(locale)

  const order = await payload
    .findByID({ collection: ORDERS_COLLECTION, id: orderId, depth: 1, overrideAccess: true })
    .catch(() => null)
  if (!order) notFound()

  const student = typeof order.student === 'object' ? order.student : null
  const studentId = student?.id
  const [payments, refunds, orderEmails, enrollment, invoice] = await Promise.all([
    payload.find({
      collection: 'payments',
      where: { order: { equals: orderId } },
      sort: '-createdAt',
      limit: 20,
      depth: 0,
      overrideAccess: true,
    }),
    payload.find({
      collection: 'refunds',
      where: { order: { equals: orderId } },
      sort: '-createdAt',
      limit: 20,
      depth: 0,
      overrideAccess: true,
    }),
    loadOrderNotifications(payload, order.orderReference),
    studentId
      ? loadPurchaseEnrollment(payload, order.orderReference, studentId)
      : Promise.resolve(null),
    loadOrderInvoice(payload, orderId),
  ])

  const money = (minor: number) => formatMinorAmount(minor, order.currency, intl)
  type Item = (typeof order.items)[number]
  type PaymentRow = (typeof payments.docs)[number]
  type RefundRow = (typeof refunds.docs)[number]
  type EmailRow = (typeof orderEmails.docs)[number]

  const dates: { key: MessageKey; value?: string | null }[] = [
    { key: 'orderCreatedAt', value: order.createdAt },
    { key: 'orderPaidAt', value: order.paidAt },
    { key: 'orderFulfilledAt', value: order.fulfilledAt },
    { key: 'orderCancelledAt', value: order.cancelledAt },
    { key: 'orderExpiresAt', value: order.expiresAt },
  ]

  return (
    <>
      <PageHeader
        back={{ href: '/os/orders', label: t(locale, 'navOrders') }}
        title={<span className="os-mono">{order.orderReference}</span>}
        meta={
          <>
            <EnumBadge domain="orderStatus" value={order.orderStatus} locale={locale} />
            <EnumBadge domain="paymentStatus" value={order.paymentStatus} locale={locale} />
            <EnumBadge domain="fulfillmentStatus" value={order.fulfillmentStatus} locale={locale} />
          </>
        }
      />

      <div className="os-stack">
        <p className="os-note">
          <Lock size={16} aria-hidden />
          <span>{t(locale, 'orderReadOnlyNote')}</span>
        </p>

        <div className="os-ops">
          <aside className="os-ops__aside os-stack">
            <SectionPanel title={t(locale, 'orderCustomer')} priority>
              {student ? (
                <div className="os-table__person">
                  <span>
                    <Link href={`/os/students/${student.id}`} className="os-table__primary">
                      {[student.firstName, student.lastName].filter(Boolean).join(' ') || student.email}
                    </Link>
                    <span className="os-table__sub os-ltr">{student.email}</span>
                  </span>
                </div>
              ) : (
                <p className="os-muted">—</p>
              )}
            </SectionPanel>
            <SectionPanel title={t(locale, 'orderEnrollmentTitle')}>
              {enrollment ? (
                <p>
                  <Link href={`/os/students?tab=access&student=${studentId}`} className="os-table__primary">
                    {typeof enrollment.course === 'object'
                      ? enrollment.course?.title || enrollment.course?.slug
                      : `#${enrollment.id}`}
                  </Link>
                  <span className="os-table__sub">
                    <EnumBadge domain="enrollmentStatus" value={enrollment.status} locale={locale} />
                  </span>
                </p>
              ) : (
                <p className="os-muted">{t(locale, 'orderNoEnrollment')}</p>
              )}
            </SectionPanel>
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
          </aside>

          <div className="os-stack">
            <SectionPanel
              title={t(locale, 'orderItems')}
              flush
              footer={
                <dl className="os-kv os-kv--compact os-totals">
                  <dt>{t(locale, 'orderSubtotal')}</dt>
                  <dd className="os-num">{money(order.subtotalMinor)}</dd>
                  {order.discountMinor ? (
                    <>
                      <dt>{t(locale, 'orderDiscount')}</dt>
                      <dd className="os-num">−{money(order.discountMinor)}</dd>
                    </>
                  ) : null}
                  {order.taxMinor ? (
                    <>
                      <dt>{t(locale, 'orderTax')}</dt>
                      <dd className="os-num">{money(order.taxMinor)}</dd>
                    </>
                  ) : null}
                  <dt className="os-totals__grand">{t(locale, 'orderTotal')}</dt>
                  <dd className="os-num os-totals__grand">{money(order.totalMinor)}</dd>
                </dl>
              }
            >
              <DataTable<Item>
                bare
                caption={t(locale, 'orderItems')}
                rows={order.items ?? []}
                rowKey={(item) => item.id ?? item.slugSnapshot}
                columns={[
                  {
                    key: 'product',
                    header: t(locale, 'colProduct'),
                    primary: true,
                    render: (item) => (
                      <span>
                        <span className="os-table__primary">{item.titleSnapshot}</span>
                        <span className="os-table__sub os-mono os-ltr">{item.slugSnapshot}</span>
                      </span>
                    ),
                  },
                  {
                    key: 'qty',
                    header: t(locale, 'quantityShort'),
                    numeric: true,
                    render: (item) => item.quantity,
                  },
                  {
                    key: 'unit',
                    header: t(locale, 'unitPrice'),
                    numeric: true,
                    render: (item) => formatMinorAmount(item.unitPriceMinor, item.currency, intl),
                  },
                  {
                    key: 'total',
                    header: t(locale, 'orderTotal'),
                    numeric: true,
                    render: (item) => formatMinorAmount(item.lineTotalMinor, item.currency, intl),
                  },
                ]}
              />
            </SectionPanel>

            <SectionPanel title={t(locale, 'orderPayments')} flush>
              {payments.docs.length === 0 ? (
                <p className="os-panel__empty-line os-muted">{t(locale, 'noPaymentsForOrder')}</p>
              ) : (
                <DataTable<PaymentRow>
                  bare
                  caption={t(locale, 'orderPayments')}
                  rows={payments.docs}
                  rowKey={(p) => p.id}
                  columns={[
                    {
                      key: 'provider',
                      header: t(locale, 'colProvider'),
                      primary: true,
                      render: (p) => (
                        <span>
                          <Link href={`/os/payments/${p.id}`} className="os-table__primary">
                            {p.provider}
                          </Link>
                          {p.providerTransactionReference ? (
                            <span className="os-table__sub os-mono os-ltr">{p.providerTransactionReference}</span>
                          ) : null}
                        </span>
                      ),
                    },
                    {
                      key: 'status',
                      header: t(locale, 'colStatus'),
                      render: (p) => <EnumBadge domain="paymentRecordStatus" value={p.status} locale={locale} />,
                    },
                    {
                      key: 'verification',
                      header: t(locale, 'colVerification'),
                      render: (p) => (
                        <EnumBadge domain="paymentVerification" value={p.verificationStatus} locale={locale} />
                      ),
                    },
                    {
                      key: 'amount',
                      header: t(locale, 'colAmount'),
                      numeric: true,
                      render: (p) => formatMinorAmount(p.amountMinor, p.currency, intl),
                    },
                  ]}
                />
              )}
            </SectionPanel>

            <SectionPanel title={t(locale, 'orderInvoiceTitle')}>
              {invoice ? (
                <dl className="os-kv os-kv--compact">
                  <dt>{t(locale, 'invoiceNumber')}</dt>
                  <dd className="os-mono">{invoice.invoiceNumber}</dd>
                  <dt>{t(locale, 'invoiceIssuedAt')}</dt>
                  <dd>
                    <time dateTime={invoice.issuedAt}>{formatDateTime(invoice.issuedAt, intl)}</time>
                  </dd>
                  <dt>{t(locale, 'invoiceViewLink')}</dt>
                  <dd>
                    <a href={invoice.publicUrl} className="os-ltr" target="_blank" rel="noreferrer">
                      {invoice.publicUrl}
                    </a>
                  </dd>
                </dl>
              ) : (
                <p className="os-muted">{t(locale, 'orderNoInvoice')}</p>
              )}
            </SectionPanel>

            <SectionPanel title={t(locale, 'orderEmailsTitle')} flush>
              {orderEmails.docs.length === 0 ? (
                <p className="os-panel__empty-line os-muted">{t(locale, 'paymentTimelineEmpty')}</p>
              ) : (
                <DataTable<EmailRow>
                  bare
                  caption={t(locale, 'orderEmailsTitle')}
                  rows={orderEmails.docs}
                  rowKey={(n) => n.id}
                  columns={[
                    {
                      key: 'type',
                      header: t(locale, 'colStatus'),
                      primary: true,
                      render: (n) => (
                        <Link href="/os/notifications" className="os-table__primary">
                          {n.notificationType}
                        </Link>
                      ),
                    },
                    {
                      key: 'outbox',
                      header: t(locale, 'colVerification'),
                      render: (n) => <EnumBadge domain="notificationStatus" value={n.status} locale={locale} />,
                    },
                    {
                      key: 'sent',
                      header: t(locale, 'colDate'),
                      render: (n) =>
                        n.sentAt ? formatDateTime(n.sentAt, intl) : <span className="os-muted">—</span>,
                    },
                  ]}
                />
              )}
            </SectionPanel>

            {refunds.docs.length > 0 ? (
              <SectionPanel title={t(locale, 'orderRefunds')} flush>
                <DataTable<RefundRow>
                  bare
                  caption={t(locale, 'orderRefunds')}
                  rows={refunds.docs}
                  rowKey={(r) => r.id}
                  columns={[
                    {
                      key: 'date',
                      header: t(locale, 'colDate'),
                      primary: true,
                      render: (r) => formatDateTime(r.createdAt, intl),
                    },
                    {
                      key: 'status',
                      header: t(locale, 'colStatus'),
                      render: (r) => <EnumBadge domain="refundStatus" value={r.status} locale={locale} />,
                    },
                    {
                      key: 'reason',
                      header: t(locale, 'colReason'),
                      render: (r) => r.reason || <span className="os-muted">—</span>,
                    },
                    {
                      key: 'amount',
                      header: t(locale, 'colAmount'),
                      numeric: true,
                      render: (r) => formatMinorAmount(r.amountMinor, r.currency, intl),
                    },
                  ]}
                />
              </SectionPanel>
            ) : null}
          </div>
        </div>
      </div>
    </>
  )
}
