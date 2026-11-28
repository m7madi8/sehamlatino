import { requireAdminSession } from '@/academy-os/auth/session'
import { EmptyState } from '@/academy-os/components/EmptyState'
import { ListPagination } from '@/academy-os/components/ListPagination'
import { PageHeading } from '@/academy-os/components/PageHeading'
import { formatDateTime } from '@/academy-os/lib/format'
import { parsePageParam } from '@/academy-os/lib/pagination'
import { t } from '@/academy-os/i18n/messages'
import { SECURITY_AUDIT_COLLECTION } from '@/lib/constants'

const LIMIT = 30

type SearchParams = Promise<{ page?: string }>

export default async function ActivityPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { payload, locale } = await requireAdminSession()
  const page = parsePageParam(sp.page)
  const intlLocale = locale === 'ar' ? 'ar-IL' : 'en-US'

  const result = await payload.find({
    collection: SECURITY_AUDIT_COLLECTION,
    limit: LIMIT,
    page,
    sort: '-createdAt',
    depth: 0,
    overrideAccess: true,
  })

  return (
    <>
      <PageHeading title={t(locale, 'navActivity')} />
      {result.docs.length === 0 ? (
        <EmptyState message={t(locale, 'empty')} />
      ) : (
        <div className="aos-table-wrap">
          <table className="aos-table">
            <thead>
              <tr>
                <th>{locale === 'ar' ? 'الحدث' : 'Event'}</th>
                <th>{locale === 'ar' ? 'النوع' : 'Subject'}</th>
                <th>{locale === 'ar' ? 'المعرّف' : 'Subject ID'}</th>
                <th>{locale === 'ar' ? 'التاريخ' : 'When'}</th>
              </tr>
            </thead>
            <tbody>
              {result.docs.map((row) => (
                <tr key={row.id}>
                  <td>{row.event}</td>
                  <td>{row.subjectType ?? '—'}</td>
                  <td>{row.subjectId ?? '—'}</td>
                  <td>{formatDateTime(row.createdAt, intlLocale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ListPagination basePath="/os/activity" page={page} totalPages={result.totalPages} />
    </>
  )
}