import { KeyRound } from 'lucide-react'
import Link from 'next/link'
import type { Where } from 'payload'

import { requireAdminSession } from '@/academy-os/auth/session'
import { EnrollmentExtendForm } from '@/academy-os/components/EnrollmentExtendForm'
import { EnrollmentGrantForm, EnrollmentRevokeButton } from '@/academy-os/components/EnrollmentGrantForm'
import { DataTable } from '@/academy-os/components/ui/DataTable'
import { EmptyState } from '@/academy-os/components/ui/EmptyState'
import { countActive, FilterBar, SelectFilter } from '@/academy-os/components/ui/FilterBar'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { Pagination } from '@/academy-os/components/ui/Pagination'
import { SectionPanel } from '@/academy-os/components/ui/SectionPanel'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t } from '@/academy-os/i18n/messages'
import { formatDate } from '@/academy-os/lib/format'
import { parsePageParam } from '@/academy-os/lib/pagination'
import { statusOptions } from '@/academy-os/lib/status-labels'
import { COURSES_COLLECTION, ENROLLMENTS_COLLECTION, STUDENTS_COLLECTION } from '@/lib/constants'

const LIMIT = 25
const STATUSES = ['scheduled', 'active', 'revoked']
const SOURCES = ['manual', 'purchase', 'gift', 'migration']

type SearchParams = Promise<{ page?: string; status?: string; source?: string; student?: string }>

export default async function EnrollmentsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { payload, locale } = await requireAdminSession()
  const page = parsePageParam(sp.page)
  const intl = intlLocale(locale)
  const status = sp.status && STATUSES.includes(sp.status) ? sp.status : undefined
  const source = sp.source && SOURCES.includes(sp.source) ? sp.source : undefined
  const preselectStudent = Number(sp.student)

  const where: Where = {}
  if (status) where.status = { equals: status }
  if (source) where.source = { equals: source }

  const [result, studentPick, coursePick] = await Promise.all([
    payload.find({
      collection: ENROLLMENTS_COLLECTION,
      where,
      limit: LIMIT,
      page,
      sort: '-createdAt',
      depth: 1,
      locale,
      overrideAccess: true,
    }),
    payload.find({
      collection: STUDENTS_COLLECTION,
      limit: 200,
      sort: 'firstName',
      depth: 0,
      overrideAccess: true,
    }),
    payload.find({
      collection: COURSES_COLLECTION,
      limit: 100,
      sort: 'sortOrder',
      depth: 0,
      locale,
      overrideAccess: true,
    }),
  ])
  const activeFilters = countActive([status, source])
  type Enrollment = (typeof result.docs)[number]

  const studentName = (e: Enrollment) => {
    const s = typeof e.student === 'object' ? e.student : null
    return s ? [s.firstName, s.lastName].filter(Boolean).join(' ') || s.email : String(e.student)
  }
  const courseName = (e: Enrollment) => {
    const c = typeof e.course === 'object' ? e.course : null
    return c ? c.title || c.slug : String(e.course)
  }

  return (
    <>
      <PageHeader title={t(locale, 'navAccess')} description={t(locale, 'accessLead')} />

      <div className="os-stack">
        <SectionPanel title={t(locale, 'grantAccess')} description={t(locale, 'grantAccessLead')}>
          <EnrollmentGrantForm
            locale={locale}
            defaultStudentId={Number.isFinite(preselectStudent) && preselectStudent > 0 ? preselectStudent : undefined}
            students={studentPick.docs.map((s) => ({
              id: s.id,
              label: `${[s.firstName, s.lastName].filter(Boolean).join(' ')} — ${s.email}`,
            }))}
            courses={coursePick.docs.map((c) => ({ id: c.id, label: c.title || c.slug }))}
          />
        </SectionPanel>

        <FilterBar locale={locale} action="/os/enrollments" label={t(locale, 'navAccess')} activeCount={activeFilters} hasRecords={result.totalDocs > 0}>
          <SelectFilter
            id="access-status"
            name="status"
            label={t(locale, 'colStatus')}
            value={status}
            allLabel={t(locale, 'allStatuses')}
            options={statusOptions('enrollmentStatus', locale)}
          />
          <SelectFilter
            id="access-source"
            name="source"
            label={t(locale, 'colSource')}
            value={source}
            allLabel={t(locale, 'allSources')}
            options={statusOptions('enrollmentSource', locale)}
          />
        </FilterBar>

        {result.docs.length === 0 ? (
          activeFilters > 0 ? (
            <EmptyState
              title={t(locale, 'noResultsTitle')}
              text={t(locale, 'noResultsText')}
              action={{ href: '/os/enrollments', label: t(locale, 'clearFilters') }}
            />
          ) : (
            <EmptyState icon={KeyRound} title={t(locale, 'accessEmptyTitle')} text={t(locale, 'accessEmptyText')} />
          )
        ) : (
          <DataTable<Enrollment>
            caption={t(locale, 'navAccess')}
            rows={result.docs}
            rowKey={(e) => e.id}
            columns={[
              {
                key: 'student',
                header: t(locale, 'colStudent'),
                primary: true,
                render: (e) => {
                  const s = typeof e.student === 'object' ? e.student : null
                  return (
                    <span>
                      {s ? (
                        <Link href={`/os/students/${s.id}`} className="os-table__primary">
                          {studentName(e)}
                        </Link>
                      ) : (
                        <span className="os-table__primary">{studentName(e)}</span>
                      )}
                      <span className="os-table__sub">{courseName(e)}</span>
                    </span>
                  )
                },
              },
              {
                key: 'status',
                header: t(locale, 'colStatus'),
                render: (e) => <EnumBadge domain="enrollmentStatus" value={e.status} locale={locale} />,
              },
              {
                key: 'source',
                header: t(locale, 'colSource'),
                render: (e) => <EnumBadge domain="enrollmentSource" value={e.source} locale={locale} />,
              },
              {
                key: 'expires',
                header: t(locale, 'colExpires'),
                nowrap: true,
                render: (e) => (e.expiresAt ? formatDate(e.expiresAt, intl) : t(locale, 'lifetime')),
              },
              {
                key: 'actions',
                header: t(locale, 'colActions'),
                actions: true,
                render: (e) =>
                  e.status === 'active' ? (
                    <span className="os-cluster os-cluster--end">
                      <EnrollmentExtendForm enrollmentId={e.id} locale={locale} currentExpires={e.expiresAt} />
                      <EnrollmentRevokeButton
                        enrollmentId={e.id}
                        locale={locale}
                        subject={`${studentName(e)} — ${courseName(e)}`}
                      />
                    </span>
                  ) : null,
              },
            ]}
          />
        )}

        <Pagination
          locale={locale}
          basePath="/os/enrollments"
          page={page}
          totalPages={result.totalPages}
          totalDocs={result.totalDocs}
          query={{ status, source }}
        />
      </div>
    </>
  )
}
