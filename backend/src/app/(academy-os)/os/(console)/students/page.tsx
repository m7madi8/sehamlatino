import Link from 'next/link'

import { requireAdminSession } from '@/academy-os/auth/session'
import { EmptyState } from '@/academy-os/components/EmptyState'
import { ListPagination } from '@/academy-os/components/ListPagination'
import { PageHeading } from '@/academy-os/components/PageHeading'
import { StatusBadge } from '@/academy-os/components/StatusBadge'
import { parsePageParam } from '@/academy-os/lib/pagination'
import { formatDateTime } from '@/academy-os/lib/format'
import { personInitials } from '@/academy-os/lib/initials'
import { t } from '@/academy-os/i18n/messages'
import { STUDENTS_COLLECTION } from '@/lib/constants'
import type { Where } from 'payload'

const LIMIT = 25

type SearchParams = Promise<{ page?: string; q?: string; status?: string }>

export default async function StudentsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { payload, locale } = await requireAdminSession()
  const page = parsePageParam(sp.page)
  const intlLocale = locale === 'ar' ? 'ar-IL' : 'en-US'

  const where: Where = {}
  if (sp.status === 'active' || sp.status === 'suspended') {
    where.accountStatus = { equals: sp.status }
  }
  if (sp.q?.trim()) {
    where.or = [
      { email: { contains: sp.q.trim() } },
      { firstName: { contains: sp.q.trim() } },
      { lastName: { contains: sp.q.trim() } },
    ]
  }

  const result = await payload.find({
    collection: STUDENTS_COLLECTION,
    where,
    limit: LIMIT,
    page,
    sort: '-createdAt',
    depth: 0,
    overrideAccess: true,
  })

  return (
    <>
      <PageHeading title={t(locale, 'navStudents')} />
      <form method="get" className="os-panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'end' }}>
        <label className="aos-field" style={{ flex: '1 1 200px', marginBottom: 0 }}>
          <span>{t(locale, 'search')}</span>
          <input name="q" defaultValue={sp.q ?? ''} placeholder="email" />
        </label>
        <label className="aos-field" style={{ marginBottom: 0 }}>
          <span>{t(locale, 'filter')}</span>
          <select name="status" defaultValue={sp.status ?? ''}>
            <option value="">{locale === 'ar' ? 'الكل' : 'All'}</option>
            <option value="active">{t(locale, 'active')}</option>
            <option value="suspended">{t(locale, 'suspended')}</option>
          </select>
        </label>
        <button type="submit" className="aos-btn aos-btn--sm">
          {t(locale, 'search')}
        </button>
      </form>

      {result.docs.length === 0 ? (
        <EmptyState message={t(locale, 'empty')} />
      ) : (
        <div className="aos-table-wrap">
          <table className="aos-table">
            <thead>
              <tr>
                <th>{locale === 'ar' ? 'الاسم' : 'Name'}</th>
                <th>{t(locale, 'email')}</th>
                <th>{locale === 'ar' ? 'التسجيل' : 'Registered'}</th>
                <th>{locale === 'ar' ? 'الحالة' : 'Status'}</th>
              </tr>
            </thead>
            <tbody>
              {result.docs.map((s) => (
                <tr key={s.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="os-student-avatar" aria-hidden>
                        {personInitials(s.firstName, s.lastName, s.email)}
                      </span>
                      <Link href={`/os/students/${s.id}`}>
                        {s.firstName} {s.lastName}
                      </Link>
                    </div>
                  </td>
                  <td>{s.email}</td>
                  <td>{formatDateTime(s.createdAt, intlLocale)}</td>
                  <td>
                    <StatusBadge tone={s.accountStatus === 'active' ? 'ok' : 'warn'}>
                      {s.accountStatus === 'active' ? t(locale, 'active') : t(locale, 'suspended')}
                    </StatusBadge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ListPagination basePath="/os/students" page={page} totalPages={result.totalPages} query={{ q: sp.q, status: sp.status }} />
    </>
  )
}