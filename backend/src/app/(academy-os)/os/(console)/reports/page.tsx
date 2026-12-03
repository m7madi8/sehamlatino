import { CreditCard } from 'lucide-react'

import { requireAdminSession } from '@/academy-os/auth/session'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { SectionPanel } from '@/academy-os/components/ui/SectionPanel'
import { intlLocale, t, tf } from '@/academy-os/i18n/messages'
import { formatMinorAmount } from '@/academy-os/lib/format'
import { DISPLAY_CURRENCIES } from '@/lib/catalog-currency'
import { summarizeVerifiedRevenueByCurrency } from '@/services/financial-reporting'
import { getConfiguredPaymentProvider } from '@/services/payment-provider'

export default async function ReportsPage() {
  const { payload, locale } = await requireAdminSession()
  const intl = intlLocale(locale)
  const revenue = await summarizeVerifiedRevenueByCurrency(payload)
  const paymentConfigured = getConfiguredPaymentProvider() !== 'unconfigured'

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
          <div className="os-currency-list os-currency-list--detailed">
            {DISPLAY_CURRENCIES.map((currency) => {
              const row = revenue[currency]
              return (
                <div key={currency} className={`os-currency${row.paidOrders > 0 ? ' has-value' : ''}`}>
                  <span className="os-currency__code">{currency}</span>
                  <span className="os-currency__value">{formatMinorAmount(row.netMinor, currency, intl)}</span>
                  <dl className="os-kv os-kv--compact os-currency__detail">
                    <dt>{t(locale, 'reportsGross')}</dt>
                    <dd className="os-num">{formatMinorAmount(row.grossMinor, currency, intl)}</dd>
                    <dt>{t(locale, 'reportsNet')}</dt>
                    <dd className="os-num">{formatMinorAmount(row.netMinor, currency, intl)}</dd>
                  </dl>
                  <span className="os-currency__sub">{tf(locale, 'financePaidOrders', { n: row.paidOrders })}</span>
                </div>
              )
            })}
          </div>
        </SectionPanel>
      </div>
    </>
  )
}
