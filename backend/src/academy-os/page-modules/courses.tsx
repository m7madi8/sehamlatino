import { GraduationCap, ImageOff, Plus } from 'lucide-react'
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
import { EnumBadge, StatusBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t, tf } from '@/academy-os/i18n/messages'
import { courseReadiness } from '@/academy-os/lib/course-readiness'
import { formatMinorAmount } from '@/academy-os/lib/format'
import { parsePageParam } from '@/academy-os/lib/pagination'
import { statusOptions } from '@/academy-os/lib/status-labels'
import type { DisplayCurrency } from '@/lib/catalog-currency'
import { COURSES_COLLECTION, LESSONS_COLLECTION } from '@/lib/constants'
import { resolveCourseCoverImage } from '@/lib/static-marketing-assets'

const LIMIT = 25
const STATUSES = ['draft', 'coming_soon', 'published', 'archived']

type SearchParams = Promise<{ page?: string; status?: string }>

export default async function CoursesPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { payload, locale } = await requireAdminSession()
  const page = parsePageParam(sp.page)
  const intl = intlLocale(locale)
  const status = sp.status && STATUSES.includes(sp.status) ? sp.status : undefined

  const where: Where = {}
  if (status) where.status = { equals: status }

  const result = await payload.find({
    collection: COURSES_COLLECTION,
    where,
    limit: LIMIT,
    page,
    sort: 'sortOrder',
    depth: 1,
    locale,
    overrideAccess: true,
  })
  const ids = result.docs.map((c) => c.id)

  const [arDocs, enDocs, lessons] = ids.length
    ? await Promise.all([
        payload.find({
          collection: COURSES_COLLECTION,
          where: { id: { in: ids } },
          limit: ids.length,
          depth: 0,
          locale: 'ar',
          select: { title: true, shortDescription: true },
          overrideAccess: true,
        }),
        payload.find({
          collection: COURSES_COLLECTION,
          where: { id: { in: ids } },
          limit: ids.length,
          depth: 0,
          locale: 'en',
          select: { title: true },
          overrideAccess: true,
        }),
        payload.find({
          collection: LESSONS_COLLECTION,
          where: { course: { in: ids } },
          limit: 5000,
          depth: 0,
          select: { course: true, status: true },
          overrideAccess: true,
        }),
      ])
    : [{ docs: [] }, { docs: [] }, { docs: [] }]

  const arById = new Map(arDocs.docs.map((d) => [d.id, d]))
  const enById = new Map(enDocs.docs.map((d) => [d.id, d]))
  const lessonCounts = new Map<number, { total: number; published: number }>()
  for (const l of lessons.docs) {
    const courseId = typeof l.course === 'object' ? l.course.id : l.course
    const entry = lessonCounts.get(courseId) ?? { total: 0, published: 0 }
    entry.total += 1
    if (l.status === 'published') entry.published += 1
    lessonCounts.set(courseId, entry)
  }

  type Course = (typeof result.docs)[number]
  const activeFilters = countActive([status])

  return (
    <>
      <PageHeader
        title={t(locale, 'navCourses')}
        actions={
          <ButtonLink href="/os/courses/new">
            <Plus size={16} aria-hidden />
            {t(locale, 'newCourse')}
          </ButtonLink>
        }
      />

      <div className="os-stack">
        <FilterBar locale={locale} action="/os/courses" label={t(locale, 'navCourses')} activeCount={activeFilters} hasRecords={result.totalDocs > 0}>
          <SelectFilter
            id="courses-status"
            name="status"
            label={t(locale, 'colStatus')}
            value={status}
            allLabel={t(locale, 'allStatuses')}
            options={statusOptions('courseStatus', locale)}
          />
        </FilterBar>

        {result.docs.length === 0 ? (
          activeFilters > 0 ? (
            <EmptyState
              title={t(locale, 'noResultsTitle')}
              text={t(locale, 'noResultsText')}
              action={{ href: '/os/courses', label: t(locale, 'clearFilters') }}
            />
          ) : (
            <EmptyState
              icon={GraduationCap}
              title={t(locale, 'coursesEmptyTitle')}
              text={t(locale, 'coursesEmptyText')}
              action={{ href: '/os/courses/new', label: t(locale, 'newCourse') }}
            />
          )
        ) : (
          <DataTable<Course>
            caption={t(locale, 'navCourses')}
            rows={result.docs}
            rowKey={(c) => c.id}
            columns={[
              {
                key: 'course',
                header: t(locale, 'colCourse'),
                primary: true,
                render: (c) => {
                  const thumb = resolveCourseCoverImage(c.slug, c.title)?.url ?? null
                  return (
                    <span className="os-table__person">
                      {thumb ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={thumb} alt="" className="os-thumb" />
                      ) : (
                        <span className="os-thumb" aria-hidden>
                          <ImageOff size={16} />
                        </span>
                      )}
                      <span>
                        <span className="os-table__primary">{c.title || c.slug}</span>
                        <span className="os-table__sub os-mono os-ltr">/{c.slug}</span>
                      </span>
                    </span>
                  )
                },
              },
              {
                key: 'status',
                header: t(locale, 'colStatus'),
                render: (c) => <EnumBadge domain="courseStatus" value={c.status} locale={locale} />,
              },
              {
                key: 'lessons',
                header: t(locale, 'colLessons'),
                numeric: true,
                render: (c) => {
                  const counts = lessonCounts.get(c.id) ?? { total: 0, published: 0 }
                  return (
                    <span>
                      {counts.published}
                      <span className="os-muted"> / {counts.total}</span>
                    </span>
                  )
                },
              },
              {
                key: 'readiness',
                header: t(locale, 'colReadiness'),
                render: (c) => {
                  const missing = courseReadiness({
                    titleAr: arById.get(c.id)?.title,
                    titleEn: enById.get(c.id)?.title,
                    shortDescriptionAr: arById.get(c.id)?.shortDescription,
                    publishedLessons: lessonCounts.get(c.id)?.published ?? 0,
                    pricing: c.pricing ?? [],
                  }).filter((item) => !item.done).length
                  return missing === 0 ? (
                    <StatusBadge tone="success">{t(locale, 'readinessComplete')}</StatusBadge>
                  ) : (
                    <StatusBadge tone="warning">{tf(locale, 'readinessMissing', { n: missing })}</StatusBadge>
                  )
                },
              },
              {
                key: 'prices',
                header: t(locale, 'colPrices'),
                render: (c) => {
                  const shown = (c.pricing ?? []).filter((p) => p.enabled && p.amountMinor > 0)
                  return shown.length ? (
                    <span className="os-num">
                      {shown
                        .map((p) => formatMinorAmount(p.amountMinor, p.currency as DisplayCurrency, intl))
                        .join(' · ')}
                    </span>
                  ) : (
                    <span className="os-muted">{t(locale, 'noPricesShown')}</span>
                  )
                },
              },
              {
                key: 'actions',
                header: t(locale, 'colActions'),
                actions: true,
                render: (c) => (
                  <div className="os-table-row-actions">
                    <ViewDetailsLink href={`/os/courses/${c.id}/edit`} locale={locale} />
                  </div>
                ),
              },
            ]}
          />
        )}

        <Pagination
          locale={locale}
          basePath="/os/courses"
          page={page}
          totalPages={result.totalPages}
          totalDocs={result.totalDocs}
          query={{ status }}
        />
      </div>
    </>
  )
}
