import { TicketPercent } from 'lucide-react'

import { requireAdminSession } from '@/academy-os/auth/session'
import { PromoEnableForm } from '@/academy-os/components/PromoEnableForm'
import { DataTable } from '@/academy-os/components/ui/DataTable'
import { EmptyState } from '@/academy-os/components/ui/EmptyState'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { t } from '@/academy-os/i18n/messages'
import { PROMO_CODES_COLLECTION, PROMO_REDEMPTIONS_COLLECTION } from '@/lib/constants'

export default async function PromosPage() {
  const { payload, locale } = await requireAdminSession()

  const result = await payload.find({
    collection: PROMO_CODES_COLLECTION,
    limit: 50,
    sort: 'code',
    depth: 0,
    overrideAccess: true,
  })
  type Promo = (typeof result.docs)[number]

  const usage = await Promise.all(
    result.docs.map(async (promo) => {
      const count = await payload.count({
        collection: PROMO_REDEMPTIONS_COLLECTION,
        where: { promo: { equals: promo.id } },
        overrideAccess: true,
      })
      return [promo.id, count.totalDocs] as const
    }),
  )
  const usedById = new Map(usage)

  return (
    <>
      <PageHeader title={t(locale, 'navPromos')} description={t(locale, 'promosLead')} />
      <div className="os-stack">
        {result.docs.length === 0 ? (
          <EmptyState icon={TicketPercent} title={t(locale, 'promosEmptyTitle')} text={t(locale, 'promosEmptyText')} />
        ) : (
          <DataTable<Promo>
            caption={t(locale, 'navPromos')}
            rows={result.docs}
            rowKey={(row) => row.id}
            columns={[
              {
                key: 'code',
                header: t(locale, 'colPromoCode'),
                primary: true,
                render: (row) => <span className="os-mono os-ltr">{row.code}</span>,
              },
              {
                key: 'course',
                header: t(locale, 'colCourse'),
                render: (row) => <span className="os-ltr">{row.courseSlug}</span>,
              },
              {
                key: 'off',
                header: t(locale, 'colDiscount'),
                render: (row) => `${row.percentOff}%`,
              },
              {
                key: 'usage',
                header: t(locale, 'colPromoUsage'),
                render: (row) => {
                  const used = usedById.get(row.id) ?? 0
                  const cap = row.maxTotalRedemptions
                  return cap ? `${used} / ${cap}` : String(used)
                },
              },
              {
                key: 'status',
                header: t(locale, 'colStatus'),
                render: (row) => (row.enabled ? t(locale, 'promoEnabled') : t(locale, 'promoDisabled')),
              },
              {
                key: 'actions',
                header: t(locale, 'colActions'),
                actions: true,
                render: (row) => (
                  <PromoEnableForm locale={locale} promoId={row.id} enabled={row.enabled === true} />
                ),
              },
            ]}
          />
        )}
      </div>
    </>
  )
}
