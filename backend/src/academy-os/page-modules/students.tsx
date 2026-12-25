import { Users } from 'lucide-react'
import type { Where } from 'payload'

import { requireAdminSession } from '@/academy-os/auth/session'
import { DataTable } from '@/academy-os/components/ui/DataTable'
import { ViewDetailsLink } from '@/academy-os/components/ui/ViewDetailsLink'
import { EmptyState } from '@/academy-os/components/ui/EmptyState'
import { countActive, FilterBar, SelectFilter } from '@/academy-os/components/ui/FilterBar'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { PageTabs } from '@/academy-os/components/ui/PageTabs'
import { Pagination } from '@/academy-os/components/ui/Pagination'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t } from '@/academy-os/i18n/messages'
import { formatDate, formatDateTime } from '@/academy-os/lib/format'
import { personInitials } from '@/academy-os/lib/initials'
import { parsePageParam } from '@/academy-os/lib/pagination'
import { STUDENTS_TABS, parseTab, studentsHref, type StudentsTab } from '@/academy-os/lib/os-routes'
import { statusOptions } from '@/academy-os/lib/status-labels'
import { EnrollmentsWorkspace } from '@/academy-os/views/EnrollmentsWorkspace'
import { LearningProgressWorkspace } from '@/academy-os/views/LearningProgressWorkspace'
import { STUDENTS_COLLECTION } from '@/lib/constants'

const LIMIT = 25

type SearchParams = Promise<{
  tab?: string
  page?: string
  q?: string
  status?: string
  source?: string
  student?: string
}>

export default async function StudentsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { payload, locale } = await requireAdminSession()
  const tab = parseTab<StudentsTab>(sp.tab, STUDENTS_TABS, 'students')

  const description =
    tab === 'access'
      ? t(locale, 'accessLead')
      : tab === 'progress'
        ? t(locale, 'navLearningProgress')
        : undefined

  return (
    <>
      <PageHeader title={t(locale, 'navStudents')} description={description} />
      <div className="os-stack">
        <PageTabs
          label={t(locale, 'navStudents')}
          value={tab}
          tabs={[
            { id: 'students', href: studentsHref('students'), label: t(locale, 'navStudents') },
            { id: 'access', href: studentsHref('access'), label: t(locale, 'navAccess') },
            { id: 'progress', href: studentsHref('progress'), label: t(locale, 'navLearningProgress') },
          ]}
        />
        {tab === 'access' ? (
          <EnrollmentsWorkspace payload={payload} locale={locale} sp={sp} />
        ) : tab === 'progress' ? (
          <LearningProgressWorkspace payload={payload} locale={locale} />
        ) : (
          <StudentsDirectory locale={locale} payload={payload} sp={sp} />
        )}
      </div>
    </>
  )
}

async function StudentsDirectory({
  payload,
  locale,
  sp,
}: {
  payload: Awaited<ReturnType<typeof requireAdminSession>>['payload']
  locale: Awaited<ReturnType<typeof requireAdminSession>>['locale']
  sp: { page?: string; q?: string; status?: string }
}) {
  const page = parsePageParam(sp.page)
  const intl = intlLocale(locale)
  const q = sp.q?.trim() ?? ''
  const status = sp.status === 'active' || sp.status === 'suspended' ? sp.status : undefined

  const where: Where = {}
  if (status) where.accountStatus = { equals: status }
  if (q) {
    where.or = [{ email: { contains: q } }, { firstName: { contains: q } }, { lastName: { contains: q } }]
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
  const activeFilters = countActive([q, status])
  type Student = (typeof result.docs)[number]

  return (
    <div className="os-stack">
      <FilterBar
        locale={locale}
        action="/os/students"
        label={t(locale, 'navStudents')}
        activeCount={activeFilters}
        hasRecords={result.totalDocs > 0}
      >
        <div className="os-field os-field--grow">
          <label className="os-field__label" htmlFor="students-q">
            {t(locale, 'studentsSearchLabel')}
          </label>
          <input
            id="students-q"
            name="q"
            type="search"
            className="os-input"
            defaultValue={q}
            placeholder={t(locale, 'studentsSearchPlaceholder')}
            autoComplete="off"
          />
        </div>
        <SelectFilter
          id="students-status"
          name="status"
          label={t(locale, 'accountStatus')}
          value={status}
          allLabel={t(locale, 'allStatuses')}
          options={statusOptions('accountStatus', locale)}
        />
      </FilterBar>

      {result.docs.length === 0 ? (
        activeFilters > 0 ? (
          <EmptyState
            title={t(locale, 'noResultsTitle')}
            text={t(locale, 'noResultsText')}
            action={{ href: '/os/students', label: t(locale, 'clearFilters') }}
          />
        ) : (
          <EmptyState icon={Users} title={t(locale, 'studentsEmptyTitle')} text={t(locale, 'studentsEmptyText')} />
        )
      ) : (
        <DataTable<Student>
          caption={t(locale, 'navStudents')}
          rows={result.docs}
          rowKey={(s) => s.id}
          columns={[
            {
              key: 'name',
              header: t(locale, 'colName'),
              primary: true,
              render: (s) => (
                <span className="os-table__person">
                  <span className="os-avatar" aria-hidden>
                    {personInitials(s.firstName, s.lastName, s.email)}
                  </span>
                  <span>
                    <span className="os-table__primary">
                      {[s.firstName, s.lastName].filter(Boolean).join(' ') || s.email}
                    </span>
                    <span className="os-table__sub os-ltr">{s.email}</span>
                  </span>
                </span>
              ),
            },
            {
              key: 'status',
              header: t(locale, 'colStatus'),
              render: (s) => <EnumBadge domain="accountStatus" value={s.accountStatus} locale={locale} />,
            },
            {
              key: 'last',
              header: t(locale, 'profileLastLogin'),
              nowrap: true,
              render: (s) =>
                s.lastLoginAt ? (
                  <time dateTime={s.lastLoginAt}>{formatDateTime(s.lastLoginAt, intl)}</time>
                ) : (
                  <span className="os-muted">{t(locale, 'neverSignedIn')}</span>
                ),
            },
            {
              key: 'registered',
              header: t(locale, 'colRegistered'),
              nowrap: true,
              render: (s) => <time dateTime={s.createdAt}>{formatDate(s.createdAt, intl)}</time>,
            },
            {
              key: 'actions',
              header: t(locale, 'colActions'),
              actions: true,
              render: (s) => (
                <div className="os-table-row-actions">
                  <ViewDetailsLink href={`/os/students/${s.id}`} locale={locale} />
                </div>
              ),
            },
          ]}
        />
      )}

      <Pagination
        locale={locale}
        basePath="/os/students"
        page={page}
        totalPages={result.totalPages}
        totalDocs={result.totalDocs}
        query={{ q: q || undefined, status }}
      />
    </div>
  )
}
