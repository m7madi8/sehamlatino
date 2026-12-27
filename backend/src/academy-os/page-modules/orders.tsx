import { requireAdminSession } from '@/academy-os/auth/session'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { PageTabs } from '@/academy-os/components/ui/PageTabs'
import { t } from '@/academy-os/i18n/messages'
import { COMMERCE_TABS, ordersHref, parseTab, type CommerceTab } from '@/academy-os/lib/os-routes'
import { OrdersTable } from '@/academy-os/views/OrdersTable'
import { HypReturnEvidenceReviewSection } from '@/academy-os/views/HypReturnEvidenceReviewSection'
import { PaymentsTable } from '@/academy-os/views/PaymentsTable'
import { RefundsTable } from '@/academy-os/views/RefundsTable'

type SearchParams = Promise<{
  tab?: string
  page?: string
  orderStatus?: string
  paymentStatus?: string
  currency?: string
  verification?: string
  status?: string
  q?: string
}>

export default async function OrdersCommercePage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { payload, locale } = await requireAdminSession()
  const tab = parseTab<CommerceTab>(sp.tab, COMMERCE_TABS, 'orders')

  const description =
    tab === 'payments' ? t(locale, 'paymentsLead') : tab === 'refunds' ? t(locale, 'refundsLead') : t(locale, 'ordersLead')

  return (
    <>
      <PageHeader title={t(locale, 'navOrdersPayments')} description={description} />
      <div className="os-stack">
        <PageTabs
          label={t(locale, 'navOrdersPayments')}
          value={tab}
          tabs={[
            { id: 'orders', href: ordersHref('orders'), label: t(locale, 'navOrders') },
            { id: 'payments', href: ordersHref('payments'), label: t(locale, 'navPayments') },
            { id: 'refunds', href: ordersHref('refunds'), label: t(locale, 'navRefunds') },
          ]}
        />
        {tab === 'payments' ? (
          <div className="os-stack">
            <HypReturnEvidenceReviewSection locale={locale} />
            <PaymentsTable payload={payload} locale={locale} sp={sp} />
          </div>
        ) : tab === 'refunds' ? (
          <RefundsTable payload={payload} locale={locale} sp={sp} />
        ) : (
          <OrdersTable payload={payload} locale={locale} sp={sp} />
        )}
      </div>
    </>
  )
}
