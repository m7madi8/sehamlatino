import Link from 'next/link'

import { requireAdminSession } from '@/academy-os/auth/session'
import { EmptyState } from '@/academy-os/components/EmptyState'
import { ListPagination } from '@/academy-os/components/ListPagination'
import { PageHeading } from '@/academy-os/components/PageHeading'
import { StatusBadge } from '@/academy-os/components/StatusBadge'
import { parsePageParam } from '@/academy-os/lib/pagination'
import { t } from '@/academy-os/i18n/messages'
import { COURSES_COLLECTION } from '@/lib/constants'
import type { Where } from 'payload'

const LIMIT = 25

type SearchParams = Promise<{ page?: string; status?: string }>

export default async function CoursesPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { payload, locale } = await requireAdminSession()
  const page = parsePageParam(sp.page)

  const where: Where = {}
  if (sp.status) where.status = { equals: sp.status }

  const result = await payload.find({
    collection: COURSES_COLLECTION,
    where,
    limit: LIMIT,
    page,
    sort: 'sortOrder',
    depth: 0,
    locale,
    overrideAccess: true,
  })

  return (
    <>
      <PageHeading
        title={t(locale, 'navCourses')}
        actions={
          <Link href="/os/courses/new" className="aos-btn aos-btn--sm">
            {locale === 'ar' ? 'كورس جديد' : 'New course'}
          </Link>
        }
      />
      <form method="get" className="aos-card" style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
        <select name="status" defaultValue={sp.status ?? ''}>
          <option value="">{locale === 'ar' ? 'كل الحالات' : 'All statuses'}</option>
          <option value="published">{t(locale, 'published')}</option>
          <option value="draft">{t(locale, 'draft')}</option>
          <option value="coming_soon">{t(locale, 'comingSoon')}</option>
          <option value="archived">{t(locale, 'archived')}</option>
        </select>
        <button type="submit" className="aos-btn aos-btn--sm">
          {t(locale, 'filter')}
        </button>
      </form>
      {result.docs.length === 0 ? (
        <EmptyState message={t(locale, 'empty')} />
      ) : (
        <div className="aos-table-wrap">
          <table className="aos-table">
            <thead>
              <tr>
                <th>{locale === 'ar' ? 'العنوان' : 'Title'}</th>
                <th>Slug</th>
                <th>{locale === 'ar' ? 'الحالة' : 'Status'}</th>
                <th>{locale === 'ar' ? 'جاهز للتجارة' : 'Commercial'}</th>
              </tr>
            </thead>
            <tbody>
              {result.docs.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link href={`/os/courses/${c.id}/edit`}>{c.title}</Link>
                  </td>
                  <td>{c.slug}</td>
                  <td>
                    <StatusBadge>{c.status}</StatusBadge>
                  </td>
                  <td>
                    <StatusBadge tone={c.commercialReady ? 'ok' : 'muted'}>
                      {c.commercialReady ? (locale === 'ar' ? 'نعم' : 'Yes') : locale === 'ar' ? 'لا' : 'No'}
                    </StatusBadge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ListPagination basePath="/os/courses" page={page} totalPages={result.totalPages} query={{ status: sp.status }} />
    </>
  )
}