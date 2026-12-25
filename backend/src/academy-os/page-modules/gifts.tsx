import { Gift, Package } from 'lucide-react'
import Link from 'next/link'
import type { Where } from 'payload'

import { requireAdminSession } from '@/academy-os/auth/session'
import { ButtonLink } from '@/academy-os/components/ui/Button'
import { DataTable } from '@/academy-os/components/ui/DataTable'
import { ViewDetailsLink } from '@/academy-os/components/ui/ViewDetailsLink'
import { EmptyState } from '@/academy-os/components/ui/EmptyState'
import { countActive, FilterBar, SelectFilter } from '@/academy-os/components/ui/FilterBar'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { Pagination } from '@/academy-os/components/ui/Pagination'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t, tf } from '@/academy-os/i18n/messages'
import { formatDate } from '@/academy-os/lib/format'
import { parsePageParam } from '@/academy-os/lib/pagination'
import { statusOptions } from '@/academy-os/lib/status-labels'
import { GIFT_VOUCHERS_COLLECTION } from '@/lib/constants'

const LIMIT = 25
const STATUSES = [
  'pending_payment',
  'issued',
  'redeemed',
  'awaiting_scheduling',
  'fulfilled',
  'expired',
  'revoked',
  'cancelled',
]

type SearchParams = Promise<{ page?: string; status?: string }>

export default async function GiftsConsolePage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { payload, locale } = await requireAdminSession()
  const page = parsePageParam(sp.page)
  const intl = intlLocale(locale)
  const status = sp.status && STATUSES.includes(sp.status) ? sp.status : undefined

  const where: Where = {}
  if (status) where.status = { equals: status }

  const vouchers = await payload.find({
    collection: GIFT_VOUCHERS_COLLECTION,
    where,
    sort: '-createdAt',
    limit: LIMIT,
    page,
    depth: 1,
    locale,
    overrideAccess: true,
  })
  type Voucher = (typeof vouchers.docs)[number]
  const activeFilters = countActive([status])

  return (
    <>
      <PageHeader
        title={t(locale, 'navGifts')}
        actions={
          <ButtonLink href="/os/gifts/products" variant="secondary">
            <Package size={16} aria-hidden />
            {t(locale, 'manageProducts')}
          </ButtonLink>
        }
      />

      <div className="os-stack">
        <FilterBar locale={locale} action="/os/gifts" label={t(locale, 'giftVouchers')} activeCount={activeFilters} hasRecords={vouchers.totalDocs > 0}>
          <SelectFilter
            id="vouchers-status"
            name="status"
            label={t(locale, 'colStatus')}
            value={status}
            allLabel={t(locale, 'allStatuses')}
            options={statusOptions('giftVoucherStatus', locale)}
          />
        </FilterBar>

        {vouchers.docs.length === 0 ? (
          activeFilters > 0 ? (
            <EmptyState
              title={t(locale, 'noResultsTitle')}
              text={t(locale, 'noResultsText')}
              action={{ href: '/os/gifts', label: t(locale, 'clearFilters') }}
            />
          ) : (
            <EmptyState icon={Gift} title={t(locale, 'vouchersEmptyTitle')} text={t(locale, 'vouchersEmptyText')} />
          )
        ) : (
          <DataTable<Voucher>
            caption={t(locale, 'giftVouchers')}
            rows={vouchers.docs}
            rowKey={(v) => v.id}
            columns={[
              {
                key: 'voucher',
                header: t(locale, 'colCode'),
                primary: true,
                render: (v) => (
                  <span>
                    <span className="os-table__primary">
                      {tf(locale, 'voucherTitle', { code: v.codeSuffix })}
                    </span>
                    <span className="os-table__sub">{v.issuedAt ? formatDate(v.issuedAt, intl) : '—'}</span>
                  </span>
                ),
              },
              {
                key: 'product',
                header: t(locale, 'colProduct'),
                render: (v) => {
                  const product = typeof v.giftProduct === 'object' ? v.giftProduct : null
                  return product?.title || product?.slug || String(v.giftProduct)
                },
              },
              {
                key: 'recipient',
                header: t(locale, 'colRecipient'),
                render: (v) =>
                  v.recipientName || v.recipientEmail ? (
                    <span>
                      {v.recipientName}
                      {v.recipientEmail ? <span className="os-table__sub os-ltr">{v.recipientEmail}</span> : null}
                    </span>
                  ) : (
                    <span className="os-muted">—</span>
                  ),
              },
              {
                key: 'status',
                header: t(locale, 'colStatus'),
                render: (v) => <EnumBadge domain="giftVoucherStatus" value={v.status} locale={locale} />,
              },
              {
                key: 'mode',
                header: t(locale, 'voucherFulfillmentMode'),
                render: (v) => <EnumBadge domain="giftFulfillmentMode" value={v.fulfillmentMode} locale={locale} />,
              },
              {
                key: 'actions',
                header: t(locale, 'colActions'),
                actions: true,
                render: (v) => (
                  <div className="os-table-row-actions">
                    <ViewDetailsLink href={`/os/gifts/vouchers/${v.id}`} locale={locale} />
                  </div>
                ),
              },
            ]}
          />
        )}

        <Pagination
          locale={locale}
          basePath="/os/gifts"
          page={page}
          totalPages={vouchers.totalPages}
          totalDocs={vouchers.totalDocs}
          query={{ status }}
        />
      </div>
    </>
  )
}
