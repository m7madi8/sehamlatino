import { Users } from 'lucide-react'
import Link from 'next/link'
import type { Where } from 'payload'

import { requireAdminSession } from '@/academy-os/auth/session'
import { DataTable } from '@/academy-os/components/ui/DataTable'
import { EmptyState } from '@/academy-os/components/ui/EmptyState'
import { countActive, FilterBar, SelectFilter } from '@/academy-os/components/ui/FilterBar'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { Pagination } from '@/academy-os/components/ui/Pagination'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t } from '@/academy-os/i18n/messages'
import { formatDate } from '@/academy-os/lib/format'
import { personInitials } from '@/academy-os/lib/initials'
import { parsePageParam } from '@/academy-os/lib/pagination'
import { statusOptions } from '@/academy-os/lib/status-labels'
import { STUDENTS_COLLECTION } from '@/lib/constants'

const LIMIT = 25

type SearchParams = Promise<{ page?: string; q?: string; status?: string }>

export default async function StudentsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { payload, locale } = await requireAdminSession()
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
    <>
      <PageHeader title={t(locale, 'navStudents')} description={t(locale, 'studentsLead')} />

      <div className="os-stack">
        <FilterBar locale={locale} action="/os/students" label={t(locale, 'navStudents')} activeCount={activeFilters} hasRecords={result.totalDocs > 0}>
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
                      <Link href={`/os/students/${s.id}`} className="os-table__primary">
                        {[s.firstName, s.lastName].filter(Boolean).join(' ') || s.email}
                      </Link>
                      <span className="os-table__sub os-ltr">{s.email}</span>
                    </span>
                  </span>
                ),
              },
              {
                key: 'registered',
                header: t(locale, 'colRegistered'),
                nowrap: true,
                render: (s) => <time dateTime={s.createdAt}>{formatDate(s.createdAt, intl)}</time>,
              },
              {
                key: 'status',
                header: t(locale, 'colStatus'),
                render: (s) => <EnumBadge domain="accountStatus" value={s.accountStatus} locale={locale} />,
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
    </>
  )
}
