import { CreditCard } from 'lucide-react'
import Link from 'next/link'

import { requireAdminSession } from '@/academy-os/auth/session'
import { DataTable } from '@/academy-os/components/ui/DataTable'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { SectionPanel } from '@/academy-os/components/ui/SectionPanel'
import { intlLocale, t, tf } from '@/academy-os/i18n/messages'
import { formatDateTime, formatMinorAmount } from '@/academy-os/lib/format'
import { DISPLAY_CURRENCIES } from '@/lib/catalog-currency'
import {
  listPendingPaymentsFollowUp,
  summarizeFinancialBucketsByCurrency,
  summarizeVerifiedRevenueByCurrency,
  type FinancialPeriodFilters,
} from '@/services/financial-reporting'
import { getConfiguredPaymentProvider } from '@/services/payment-provider'

type SearchParams = Promise<{ from?: string; to?: string }>

function parseFilters(sp: { from?: string; to?: string }): FinancialPeriodFilters {
  const filters: FinancialPeriodFilters = {}
  if (sp.from) {
    const d = new Date(sp.from)
    if (!Number.isNaN(d.getTime())) filters.from = d
  }
  if (sp.to) {
    const d = new Date(sp.to)
    if (!Number.isNaN(d.getTime())) filters.to = d
  }
  return filters
}

function filterQuery(sp: { from?: string; to?: string }): string {
  const q = new URLSearchParams()
  if (sp.from) q.set('from', sp.from)
  if (sp.to) q.set('to', sp.to)
  const s = q.toString()
  return s ? `?${s}` : ''
}

export default async function ReportsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { payload, locale } = await requireAdminSession()
  const intl = intlLocale(locale)
  const filters = parseFilters(sp)
  const [revenue, buckets, pending] = await Promise.all([
    summarizeVerifiedRevenueByCurrency(payload, filters),
    summarizeFinancialBucketsByCurrency(payload, filters),
    listPendingPaymentsFollowUp(payload, 20),
  ])
  const paymentConfigured = getConfiguredPaymentProvider() !== 'unconfigured'
  const csvHref = `/os/api/reports/revenue.csv${filterQuery(sp)}`

  return (
    <>
      <PageHeader title={t(locale, 'navReports')} description={t(locale, 'reportsLead')} />

      <div className="os-stack">
        {!paymentConfigured ? (
          <div className="os-note">
            <CreditCard size={16} aria-hidden />
            <div>
              <strong>{t(locale, 'financeNotConfiguredTitle')}</strong>
              <p>{t(locale, 'financeNotConfiguredText')}</p>
            </div>
          </div>
        ) : null}

        <SectionPanel title={t(locale, 'reportsByCurrency')}>
          <form className="os-filter-bar" method="get" action="/os/reports">
            <div className="os-field">
              <label className="os-field__label" htmlFor="reports-from">
                {t(locale, 'reportsDateFrom')}
              </label>
              <input id="reports-from" className="os-input" type="date" name="from" defaultValue={sp.from ?? ''} />
            </div>
            <div className="os-field">
              <label className="os-field__label" htmlFor="reports-to">
                {t(locale, 'reportsDateTo')}
              </label>
              <input id="reports-to" className="os-input" type="date" name="to" defaultValue={sp.to ?? ''} />
            </div>
            <div className="os-filter-bar__actions">
              <button type="submit" className="os-btn os-btn--secondary">
                {t(locale, 'reportsApplyFilters')}
              </button>
              <Link href={csvHref} className="os-btn os-btn--quiet">
                {t(locale, 'reportsExportCsv')}
              </Link>
            </div>
          </form>

          <div className="os-currency-list os-currency-list--detailed">
            {DISPLAY_CURRENCIES.map((currency) => {
              const row = revenue[currency]
              const bucket = buckets[currency]
              return (
                <div key={currency} className={`os-currency${row.paidOrders > 0 ? ' has-value' : ''}`}>
                  <span className="os-currency__code">{currency}</span>
                  <span className="os-currency__value">{formatMinorAmount(row.netMinor, currency, intl)}</span>
                  <dl className="os-kv os-kv--compact os-currency__detail">
                    <dt>{t(locale, 'reportsGross')}</dt>
                    <dd className="os-num">{formatMinorAmount(row.grossMinor, currency, intl)}</dd>
                    <dt>{t(locale, 'reportsNet')}</dt>
                    <dd className="os-num">{formatMinorAmount(row.netMinor, currency, intl)}</dd>
                    <dt>{t(locale, 'reportsConfirmed')}</dt>
                    <dd className="os-num">
                      {formatMinorAmount(bucket.confirmedMinor, currency, intl)} ({bucket.confirmedCount})
                    </dd>
                    <dt>{t(locale, 'reportsPending')}</dt>
                    <dd className="os-num">
                      {formatMinorAmount(bucket.pendingMinor, currency, intl)} ({bucket.pendingCount})
                    </dd>
                    <dt>{t(locale, 'reportsFailed')}</dt>
                    <dd className="os-num">
                      {formatMinorAmount(bucket.failedMinor, currency, intl)} ({bucket.failedCount})
                    </dd>
                  </dl>
                  <span className="os-currency__sub">{tf(locale, 'financePaidOrders', { n: row.paidOrders })}</span>
                </div>
              )
            })}
          </div>
        </SectionPanel>

        {pending.length > 0 ? (
          <SectionPanel title={t(locale, 'reportsPendingFollowUp')} description={t(locale, 'reportsPendingFollowUpLead')} flush>
            <DataTable
              caption={t(locale, 'reportsPendingFollowUp')}
              rows={pending}
              rowKey={(r) => r.paymentId}
              columns={[
                {
                  key: 'order',
                  header: t(locale, 'colReference'),
                  primary: true,
                  render: (r) =>
                    r.orderReference ? (
                      <Link href={`/os/orders/${r.orderId}`} className="os-table__primary os-mono">
                        {r.orderReference}
                      </Link>
                    ) : (
                      <span className="os-mono">#{r.orderId}</span>
                    ),
                },
                {
                  key: 'amount',
                  header: t(locale, 'colAmount'),
                  numeric: true,
                  render: (r) => formatMinorAmount(r.amountMinor, r.currency, intl),
                },
                {
                  key: 'status',
                  header: t(locale, 'colStatus'),
                  render: (r) => (
                    <span>
                      {r.status} / {r.verificationStatus}
                    </span>
                  ),
                },
                {
                  key: 'created',
                  header: t(locale, 'orderCreatedAt'),
                  render: (r) => <time dateTime={r.createdAt}>{formatDateTime(r.createdAt, intl)}</time>,
                },
              ]}
            />
          </SectionPanel>
        ) : null}
      </div>
    </>
  )
}