import { BookOpenCheck } from 'lucide-react'
import type { Payload } from 'payload'

import { DataTable } from '@/academy-os/components/ui/DataTable'
import { ViewDetailsLink } from '@/academy-os/components/ui/ViewDetailsLink'
import { EmptyState } from '@/academy-os/components/ui/EmptyState'
import { MetricStrip } from '@/academy-os/components/ui/MetricStrip'
import { SectionPanel } from '@/academy-os/components/ui/SectionPanel'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t, type OsLocale } from '@/academy-os/i18n/messages'
import { formatDateTime, formatNumber } from '@/academy-os/lib/format'
import { LESSON_PROGRESS_COLLECTION } from '@/lib/constants'
import { loadLearningInsightsMetrics } from '@/services/learning-progress'

type Props = {
  payload: Payload
  locale: OsLocale
}

export async function LearningProgressWorkspace({ payload, locale }: Props) {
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
                  return <span className="os-table__primary">{label}</span>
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
              {
                key: 'actions',
                header: t(locale, 'colActions'),
                actions: true,
                render: (row) => {
                  const student = typeof row.student === 'object' ? row.student : null
                  if (!student) return <span className="os-muted">—</span>
                  return (
                    <div className="os-table-row-actions">
                      <ViewDetailsLink href={`/os/students/${student.id}`} locale={locale} />
                    </div>
                  )
                },
              },
            ]}
          />
        )}
      </SectionPanel>
    </div>
  )
}
