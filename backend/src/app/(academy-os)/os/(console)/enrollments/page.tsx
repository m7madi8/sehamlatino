import { requireAdminSession } from '@/academy-os/auth/session'
import { EmptyState } from '@/academy-os/components/EmptyState'
import { EnrollmentGrantForm, EnrollmentRevokeButton } from '@/academy-os/components/EnrollmentGrantForm'
import { ListPagination } from '@/academy-os/components/ListPagination'
import { PageHeading } from '@/academy-os/components/PageHeading'
import { StatusBadge } from '@/academy-os/components/StatusBadge'
import { formatDateTime } from '@/academy-os/lib/format'
import { parsePageParam } from '@/academy-os/lib/pagination'
import { t } from '@/academy-os/i18n/messages'
import { COURSES_COLLECTION, ENROLLMENTS_COLLECTION, STUDENTS_COLLECTION } from '@/lib/constants'
import type { Where } from 'payload'

const LIMIT = 25

type SearchParams = Promise<{ page?: string; status?: string; source?: string }>

export default async function EnrollmentsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { payload, locale } = await requireAdminSession()
  const page = parsePageParam(sp.page)
  const intlLocale = locale === 'ar' ? 'ar-IL' : 'en-US'

  const where: Where = {}
  if (sp.status) where.status = { equals: sp.status }
  if (sp.source) where.source = { equals: sp.source }

  const [result, studentPick, coursePick] = await Promise.all([
    payload.find({
      collection: ENROLLMENTS_COLLECTION,
      where,
      limit: LIMIT,
      page,
      sort: '-createdAt',
      depth: 1,
      overrideAccess: true,
    }),
    payload.find({
      collection: STUDENTS_COLLECTION,
      limit: 80,
      sort: '-createdAt',
      depth: 0,
      overrideAccess: true,
    }),
    payload.find({
      collection: COURSES_COLLECTION,
      limit: 80,
      sort: 'sortOrder',
      depth: 0,
      locale,
      overrideAccess: true,
    }),
  ])

  return (
    <>
      <PageHeading title={t(locale, 'navEnrollments')} />
      <EnrollmentGrantForm
        locale={locale}
        students={studentPick.docs.map((s) => ({ id: s.id, label: `${s.firstName} ${s.lastName} — ${s.email}` }))}
        courses={coursePick.docs.map((c) => ({ id: c.id, label: `${c.title} (${c.slug})` }))}
      />
      <form method="get" className="aos-card" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <select name="status" defaultValue={sp.status ?? ''}>
          <option value="">{locale === 'ar' ? 'كل الحالات' : 'All statuses'}</option>
          <option value="active">{t(locale, 'active')}</option>
          <option value="scheduled">{t(locale, 'scheduled')}</option>
          <option value="revoked">{t(locale, 'revoked')}</option>
        </select>
        <select name="source" defaultValue={sp.source ?? ''}>
          <option value="">{locale === 'ar' ? 'كل المصادر' : 'All sources'}</option>
          <option value="manual">{locale === 'ar' ? 'يدوي' : 'Manual'}</option>
          <option value="purchase">{locale === 'ar' ? 'شراء' : 'Purchase'}</option>
          <option value="migration">{locale === 'ar' ? 'ترحيل' : 'Migration'}</option>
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
                <th>{t(locale, 'navStudents')}</th>
                <th>{t(locale, 'navCourses')}</th>
                <th>{locale === 'ar' ? 'الحالة' : 'Status'}</th>
                <th>{locale === 'ar' ? 'المصدر' : 'Source'}</th>
                <th>{locale === 'ar' ? 'ينتهي' : 'Expires'}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {result.docs.map((e) => {
                const student = typeof e.student === 'object' ? e.student : null
                const course = typeof e.course === 'object' ? e.course : null
                return (
                  <tr key={e.id}>
                    <td>{student ? `${student.firstName} ${student.lastName}` : String(e.student)}</td>
                    <td>{course?.slug ?? String(e.course)}</td>
                    <td>
                      <StatusBadge tone={e.status === 'active' ? 'ok' : 'muted'}>{e.status}</StatusBadge>
                    </td>
                    <td>{e.source}</td>
                    <td>{e.expiresAt ? formatDateTime(e.expiresAt, intlLocale) : locale === 'ar' ? 'مدى الحياة' : 'Lifetime'}</td>
                    <td>
                      {e.status === 'active' ? <EnrollmentRevokeButton enrollmentId={e.id} locale={locale} /> : null}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <ListPagination
        basePath="/os/enrollments"
        page={page}
        totalPages={result.totalPages}
        query={{ status: sp.status, source: sp.source }}
      />
    </>
  )
}