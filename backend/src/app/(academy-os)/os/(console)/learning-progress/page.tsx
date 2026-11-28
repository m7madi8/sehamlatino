import { requireAdminSession } from '@/academy-os/auth/session'
import { EmptyState } from '@/academy-os/components/EmptyState'
import { PageHeading } from '@/academy-os/components/PageHeading'
import { formatDateTime } from '@/academy-os/lib/format'
import { t } from '@/academy-os/i18n/messages'
import { LESSON_PROGRESS_COLLECTION } from '@/lib/constants'
import { loadLearningInsightsMetrics } from '@/services/learning-progress'

export default async function LearningProgressPage() {
  const { payload, locale } = await requireAdminSession()
  const intlLocale = locale === 'ar' ? 'ar-IL' : 'en-US'
  const metrics = await loadLearningInsightsMetrics(payload)

  const recent = await payload.find({
    collection: LESSON_PROGRESS_COLLECTION,
    sort: '-lastWatchedAt',
    limit: 25,
    depth: 1,
    overrideAccess: true,
  })

  const cards = [
    {
      label: locale === 'ar' ? 'بدأن التعلّم' : 'Started learning',
      value: metrics.studentsWhoStarted,
    },
    {
      label: locale === 'ar' ? 'دروس مكتملة' : 'Completed lessons',
      value: metrics.completedLessonRecords,
    },
    {
      label: locale === 'ar' ? 'إكمال دورات' : 'Course completions',
      value: metrics.courseCompletions,
    },
    {
      label: locale === 'ar' ? 'نشطات (٧ أيام)' : 'Active (7 days)',
      value: metrics.recentlyActiveLearners,
    },
    {
      label: locale === 'ar' ? 'متابعة التعلّم' : 'Continue learning',
      value: metrics.continueLearningRows,
    },
  ]

  return (
    <>
      <PageHeading
        title={t(locale, 'navLearningProgress')}
        lead={
          locale === 'ar'
            ? 'مؤشرات مبنية على سجلات التقدّم الفعلية — بدون محاكاة.'
            : 'Metrics from real progress records — no simulated analytics.'
        }
      />
      <div className="aos-kpi-grid">
        {cards.map((card) => (
          <article key={card.label} className="aos-card aos-kpi">
            <p className="aos-kpi-label">{card.label}</p>
            <p className="aos-kpi-value">{card.value}</p>
          </article>
        ))}
      </div>
      <section className="aos-card" style={{ marginTop: '1rem' }}>
        <h2 className="aos-h1" style={{ fontSize: '1.05rem' }}>
          {locale === 'ar' ? 'آخر نشاط تعلّم' : 'Recent learning activity'}
        </h2>
        {!recent.docs.length ? (
          <EmptyState message={t(locale, 'empty')} />
        ) : (
          <div className="aos-table-wrap">
            <table className="aos-table">
              <thead>
                <tr>
                  <th>{locale === 'ar' ? 'الطالبة' : 'Student'}</th>
                  <th>{locale === 'ar' ? 'الدرس' : 'Lesson'}</th>
                  <th>{locale === 'ar' ? 'الحالة' : 'Status'}</th>
                  <th>{locale === 'ar' ? 'آخر مشاهدة' : 'Last watched'}</th>
                </tr>
              </thead>
              <tbody>
                {recent.docs.map((row) => {
                  const student = typeof row.student === 'object' ? row.student : null
                  const lesson = typeof row.lesson === 'object' ? row.lesson : null
                  const studentLabel = student
                    ? [student.firstName, student.lastName].filter(Boolean).join(' ') || student.email
                    : '—'
                  return (
                    <tr key={row.id}>
                      <td>
                        {student ? (
                          <a href={`/os/students/${student.id}`}>{studentLabel}</a>
                        ) : (
                          studentLabel
                        )}
                      </td>
                      <td>{lesson?.title ?? String(row.lesson)}</td>
                      <td>{row.completionStatus}</td>
                      <td>
                        {row.lastWatchedAt ? formatDateTime(row.lastWatchedAt, intlLocale) : '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}