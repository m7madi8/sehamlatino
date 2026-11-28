import { requireAdminSession } from '@/academy-os/auth/session'
import { EmptyState } from '@/academy-os/components/EmptyState'
import { ListPagination } from '@/academy-os/components/ListPagination'
import { PageHeading } from '@/academy-os/components/PageHeading'
import { StatusBadge } from '@/academy-os/components/StatusBadge'
import { formatDateTime, formatMinorAmount } from '@/academy-os/lib/format'
import { parsePageParam } from '@/academy-os/lib/pagination'
import { t } from '@/academy-os/i18n/messages'
import { REFUNDS_COLLECTION } from '@/lib/constants'

const LIMIT = 25

type SearchParams = Promise<{ page?: string }>

export default async function RefundsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { payload, locale } = await requireAdminSession()
  const page = parsePageParam(sp.page)
  const intlLocale = locale === 'ar' ? 'ar-IL' : 'en-US'

  const result = await payload.find({
    collection: REFUNDS_COLLECTION,
    limit: LIMIT,
    page,
    sort: '-createdAt',
    depth: 1,
    overrideAccess: true,
  })

  return (
    <>
      <PageHeading
        title={t(locale, 'navRefunds')}
        lead={locale === 'ar' ? 'سجل الاسترداد للقراءة — لا إرسال لمزوّد بعد.' : 'Refund history is read-only — provider submission not live.'}
      />
      {result.docs.length === 0 ? (
        <EmptyState message={t(locale, 'empty')} />
      ) : (
        <div className="aos-table-wrap">
          <table className="aos-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>{locale === 'ar' ? 'المبلغ' : 'Amount'}</th>
                <th>{locale === 'ar' ? 'الحالة' : 'Status'}</th>
                <th>{locale === 'ar' ? 'التاريخ' : 'Date'}</th>
              </tr>
            </thead>
            <tbody>
              {result.docs.map((r) => (
                <tr key={r.id}>
                  <td>{r.id}</td>
                  <td>{formatMinorAmount(r.amountMinor, r.currency, intlLocale)}</td>
                  <td>
                    <StatusBadge>{r.status}</StatusBadge>
                  </td>
                  <td>{formatDateTime(r.createdAt, intlLocale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ListPagination basePath="/os/refunds" page={page} totalPages={result.totalPages} />
    </>
  )
}