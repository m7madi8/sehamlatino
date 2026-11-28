import { requireAdminSession } from '@/academy-os/auth/session'
import { PageHeading } from '@/academy-os/components/PageHeading'
import { formatMinorAmount } from '@/academy-os/lib/format'
import { t } from '@/academy-os/i18n/messages'
import { DISPLAY_CURRENCIES } from '@/lib/catalog-currency'
import { summarizeVerifiedRevenueByCurrency } from '@/services/financial-reporting'

export default async function ReportsPage() {
  const { payload, locale } = await requireAdminSession()
  const intlLocale = locale === 'ar' ? 'ar-IL' : 'en-US'
  const revenue = await summarizeVerifiedRevenueByCurrency(payload)

  return (
    <>
      <PageHeading
        title={t(locale, 'navReports')}
        lead={
          locale === 'ar'
            ? 'إيراد مُحقّق فقط من طلبات مدفوعة ومؤكدة — بدون دمج العملات.'
            : 'Verified revenue from paid, confirmed orders only — currencies are not combined.'
        }
      />
      <div className="aos-kpis">
        {DISPLAY_CURRENCIES.map((currency) => {
          const row = revenue[currency]
          return (
            <div className="aos-kpi" key={currency}>
              <small>{currency}</small>
              <strong>{formatMinorAmount(row.netMinor, currency, intlLocale)}</strong>
              <span style={{ fontSize: '0.75rem', color: 'var(--aos-muted)' }}>
                {row.paidOrders} {locale === 'ar' ? 'طلب' : 'orders'}
              </span>
            </div>
          )
        })}
      </div>
      <section className="aos-card">
        <p style={{ margin: 0, color: 'var(--aos-muted)', fontSize: '0.88rem' }}>
          {t(locale, 'paymentNotImplemented')}
        </p>
      </section>
    </>
  )
}