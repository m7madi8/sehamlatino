import { requireAdminSession } from '@/academy-os/auth/session'
import { EmptyState } from '@/academy-os/components/EmptyState'
import { ListPagination } from '@/academy-os/components/ListPagination'
import { PageHeading } from '@/academy-os/components/PageHeading'
import { StatusBadge } from '@/academy-os/components/StatusBadge'
import { formatDateTime, formatMinorAmount } from '@/academy-os/lib/format'
import { parsePageParam } from '@/academy-os/lib/pagination'
import { t } from '@/academy-os/i18n/messages'
import { PAYMENTS_COLLECTION } from '@/lib/constants'

const LIMIT = 25

type SearchParams = Promise<{ page?: string }>

export default async function PaymentsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { payload, locale } = await requireAdminSession()
  const page = parsePageParam(sp.page)
  const intlLocale = locale === 'ar' ? 'ar-IL' : 'en-US'

  const result = await payload.find({
    collection: PAYMENTS_COLLECTION,
    limit: LIMIT,
    page,
    sort: '-createdAt',
    depth: 1,
    overrideAccess: true,
  })

  return (
    <>
      <PageHeading title={t(locale, 'navPayments')} lead={t(locale, 'paymentNotImplemented')} />
      {result.docs.length === 0 ? (
        <EmptyState message={t(locale, 'empty')} />
      ) : (
        <div className="aos-table-wrap">
          <table className="aos-table">
            <thead>
              <tr>
                <th>{locale === 'ar' ? 'المرجع' : 'Reference'}</th>
                <th>{locale === 'ar' ? 'المزوّد' : 'Provider'}</th>
                <th>{locale === 'ar' ? 'المبلغ' : 'Amount'}</th>
                <th>{locale === 'ar' ? 'الحالة' : 'Status'}</th>
                <th>{locale === 'ar' ? 'التحقق' : 'Verification'}</th>
                <th>{locale === 'ar' ? 'التاريخ' : 'Date'}</th>
              </tr>
            </thead>
            <tbody>
              {result.docs.map((p) => (
                <tr key={p.id}>
                  <td>{p.providerTransactionReference ?? p.id}</td>
                  <td>{p.provider ?? '—'}</td>
                  <td>
                    {formatMinorAmount(p.amountMinor, p.currency, intlLocale)}
                  </td>
                  <td>
                    <StatusBadge>{p.status}</StatusBadge>
                  </td>
                  <td>
                    <StatusBadge tone={p.verificationStatus === 'verified' ? 'ok' : 'warn'}>
                      {p.verificationStatus}
                    </StatusBadge>
                  </td>
                  <td>{formatDateTime(p.createdAt, intlLocale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ListPagination basePath="/os/payments" page={page} totalPages={result.totalPages} />
    </>
  )
}