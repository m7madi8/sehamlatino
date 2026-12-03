import { BookOpenCheck } from 'lucide-react'
import Link from 'next/link'

import { requireAdminSession } from '@/academy-os/auth/session'
import { DataTable } from '@/academy-os/components/ui/DataTable'
import { EmptyState } from '@/academy-os/components/ui/EmptyState'
import { MetricStrip } from '@/academy-os/components/ui/MetricStrip'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { SectionPanel } from '@/academy-os/components/ui/SectionPanel'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t } from '@/academy-os/i18n/messages'
import { formatDateTime, formatNumber } from '@/academy-os/lib/format'
import { LESSON_PROGRESS_COLLECTION } from '@/lib/constants'
import { loadLearningInsightsMetrics } from '@/services/learning-progress'

export default async function LearningProgressPage() {
  const { payload, locale } = await requireAdminSession()
  const intl = intlLocale(locale)
  const nf = (n: number) => formatNumber(n, intl)

  const [metrics, recent] = await Promise.all([
    loadLearningInsightsMetrics(payload),
    payload.find({
      collection: LESSON_PROGRESS_COLLECTION,
      sort: '-lastWatchedAt',
      limit: 25,
      depth: 1,
      locale,
      overrideAccess: true,
    }),
  ])
  type Row = (typeof recent.docs)[number]

  return (
    <>
      <PageHeader title={t(locale, 'navLearningProgress')} description={t(locale, 'learningLead')} />

      <div className="os-stack">
        <MetricStrip
          label={t(locale, 'navLearningProgress')}
          metrics={[
            { key: 'started', label: t(locale, 'learningStarted'), value: nf(metrics.studentsWhoStarted) },
            { key: 'completed', label: t(locale, 'learningCompletedLessons'), value: nf(metrics.completedLessonRecords) },
            { key: 'courses', label: t(locale, 'lpCourseCompletions'), value: nf(metrics.courseCompletions) },
            { key: 'active', label: t(locale, 'learningActive7d'), value: nf(metrics.recentlyActiveLearners) },
            { key: 'continue', label: t(locale, 'lpContinue'), value: nf(metrics.continueLearningRows) },
          ]}
        />

        <SectionPanel title={t(locale, 'lpRecentTitle')} flush>
          {recent.docs.length === 0 ? (
            <EmptyState compact icon={BookOpenCheck} title={t(locale, 'learningEmpty')} text={t(locale, 'lpEmptyText')} />
          ) : (
            <DataTable<Row>
              bare
              caption={t(locale, 'lpRecentTitle')}
              rows={recent.docs}
              rowKey={(r) => r.id}
              columns={[
                {
                  key: 'student',
                  header: t(locale, 'colStudent'),
                  primary: true,
                  render: (row) => {
                    const student = typeof row.student === 'object' ? row.student : null
                    const label = student
                      ? [student.firstName, student.lastName].filter(Boolean).join(' ') || student.email
                      : '—'
                    return student ? (
                      <Link href={`/os/students/${student.id}`} className="os-table__primary">
                        {label}
                      </Link>
                    ) : (
                      label
                    )
                  },
                },
                {
                  key: 'lesson',
                  header: t(locale, 'colLesson'),
                  render: (row) => {
                    const lesson = typeof row.lesson === 'object' ? row.lesson : null
                    const course = typeof row.course === 'object' ? row.course : null
                    return (
                      <span>
                        {lesson?.title ?? String(row.lesson)}
                        {course ? <span className="os-table__sub">{course.title || course.slug}</span> : null}
                      </span>
                    )
                  },
                },
                {
                  key: 'status',
                  header: t(locale, 'colStatus'),
                  render: (row) => <EnumBadge domain="progressStatus" value={row.completionStatus} locale={locale} />,
                },
                {
                  key: 'last',
                  header: t(locale, 'colLastActivity'),
                  nowrap: true,
                  render: (row) =>
                    row.lastWatchedAt ? (
                      <time dateTime={row.lastWatchedAt}>{formatDateTime(row.lastWatchedAt, intl)}</time>
                    ) : (
                      '—'
                    ),
                },
              ]}
            />
          )}
        </SectionPanel>
      </div>
    </>
  )
}
