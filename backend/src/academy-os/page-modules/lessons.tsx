import { MonitorPlay, Plus } from 'lucide-react'
import Link from 'next/link'

import { requireAdminSession } from '@/academy-os/auth/session'
import { ButtonLink } from '@/academy-os/components/ui/Button'
import { DataTable } from '@/academy-os/components/ui/DataTable'
import { ViewDetailsLink } from '@/academy-os/components/ui/ViewDetailsLink'
import { EmptyState } from '@/academy-os/components/ui/EmptyState'
import { countActive, FilterBar, SelectFilter } from '@/academy-os/components/ui/FilterBar'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { SectionPanel } from '@/academy-os/components/ui/SectionPanel'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { t, tf } from '@/academy-os/i18n/messages'
import { COURSES_COLLECTION, LESSONS_COLLECTION } from '@/lib/constants'

type SearchParams = Promise<{ course?: string }>

export default async function LessonsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { payload, locale } = await requireAdminSession()
  const courseFilter = Number(sp.course)
  const hasCourseFilter = Number.isFinite(courseFilter) && courseFilter > 0

  const [courses, lessons] = await Promise.all([
    payload.find({
      collection: COURSES_COLLECTION,
      sort: 'sortOrder',
      limit: 100,
      depth: 0,
      locale,
      select: { title: true, slug: true, status: true },
      overrideAccess: true,
    }),
    payload.find({
      collection: LESSONS_COLLECTION,
      where: hasCourseFilter ? { course: { equals: courseFilter } } : {},
      sort: 'sortOrder',
      limit: 1000,
      depth: 0,
      locale,
      overrideAccess: true,
    }),
  ])

  type Lesson = (typeof lessons.docs)[number]
  const byCourse = new Map<number, Lesson[]>()
  for (const lesson of lessons.docs) {
    const id = typeof lesson.course === 'object' ? lesson.course.id : lesson.course
    byCourse.set(id, [...(byCourse.get(id) ?? []), lesson])
  }
  const groups = courses.docs
    .filter((c) => (hasCourseFilter ? c.id === courseFilter : true))
    .map((course) => ({ course, lessons: byCourse.get(course.id) ?? [] }))
    .filter((g) => g.lessons.length > 0 || hasCourseFilter)

  return (
    <>
      <PageHeader title={t(locale, 'navLessons')} />

      <div className="os-stack">
        <FilterBar
          locale={locale}
          action="/os/lessons"
          label={t(locale, 'navLessons')}
          activeCount={countActive([hasCourseFilter ? String(courseFilter) : undefined])}
        >
          <SelectFilter
            id="lessons-course"
            name="course"
            label={t(locale, 'colCourse')}
            value={hasCourseFilter ? String(courseFilter) : undefined}
            allLabel={t(locale, 'allCourses')}
            options={courses.docs.map((c) => ({ value: String(c.id), label: c.title || c.slug }))}
          />
        </FilterBar>

        {groups.length === 0 ? (
          <EmptyState
            icon={MonitorPlay}
            title={t(locale, 'lessonsEmptyTitle')}
            text={t(locale, 'lessonsEmptyText')}
            action={{ href: '/os/courses', label: t(locale, 'navCourses') }}
          />
        ) : (
          groups.map(({ course, lessons: rows }) => (
            <SectionPanel
              key={course.id}
              flush
              title={
                <Link href={`/os/courses/${course.id}/edit`} className="os-link-quiet">
                  {course.title || course.slug}
                </Link>
              }
              description={tf(locale, 'lessonCountLabel', { n: rows.length })}
              action={
                <ButtonLink href={`/os/lessons/new?courseId=${course.id}`} variant="secondary" size="sm">
                  <Plus size={16} aria-hidden />
                  {t(locale, 'newLesson')}
                </ButtonLink>
              }
            >
              {rows.length === 0 ? (
                <p className="os-panel__empty-line os-muted">{t(locale, 'noLessonsYet')}</p>
              ) : (
                <DataTable<Lesson>
                  bare
                  caption={course.title || course.slug}
                  rows={rows}
                  rowKey={(l) => l.id}
                  columns={[
                    {
                      key: 'lesson',
                      header: t(locale, 'colLesson'),
                      primary: true,
                      render: (l) => (
                        <span className="os-table__person">
                          <span className="os-curriculum__order" aria-hidden>
                            {l.sortOrder}
                          </span>
                          <span className="os-table__primary">
                            <span className="os-visually-hidden">{l.sortOrder}. </span>
                            {l.title}
                          </span>
                        </span>
                      ),
                    },
                    {
                      key: 'status',
                      header: t(locale, 'colStatus'),
                      render: (l) => <EnumBadge domain="lessonStatus" value={l.status} locale={locale} />,
                    },
                    {
                      key: 'video',
                      header: t(locale, 'colVideo'),
                      render: (l) => (
                        <EnumBadge domain="videoConfiguration" value={l.videoConfigurationStatus} locale={locale} />
                      ),
                    },
                    {
                      key: 'verification',
                      header: t(locale, 'colVerification'),
                      render: (l) => (
                        <EnumBadge domain="videoVerification" value={l.videoVerificationStatus} locale={locale} />
                      ),
                    },
                    {
                      key: 'actions',
                      header: t(locale, 'colActions'),
                      actions: true,
                      render: (l) => (
                        <div className="os-table-row-actions">
                          <ViewDetailsLink href={`/os/lessons/${l.id}/edit`} locale={locale} />
                        </div>
                      ),
                    },
                  ]}
                />
              )}
            </SectionPanel>
          ))
        )}
      </div>
    </>
  )
}
