import Link from 'next/link'
import { notFound } from 'next/navigation'

import { requireAdminSession } from '@/academy-os/auth/session'
import { PageHeading } from '@/academy-os/components/PageHeading'
import { StatusBadge } from '@/academy-os/components/StatusBadge'
import { EnrollmentRevokeButton } from '@/academy-os/components/EnrollmentGrantForm'
import { EnrollmentExtendForm } from '@/academy-os/components/EnrollmentExtendForm'
import { StudentAccountActions } from '@/academy-os/components/StudentAccountActions'
import { formatDateTime } from '@/academy-os/lib/format'
import { t } from '@/academy-os/i18n/messages'
import {
  ENROLLMENTS_COLLECTION,
  LESSON_PROGRESS_COLLECTION,
  ORDERS_COLLECTION,
  STUDENTS_COLLECTION,
} from '@/lib/constants'
import { getCourseProgressSummary } from '@/services/learning-progress'

type Params = Promise<{ id: string }>

export default async function StudentProfilePage({ params }: { params: Params }) {
  const { id } = await params
  const studentId = Number(id)
  if (!Number.isFinite(studentId)) notFound()

  const { payload, locale } = await requireAdminSession()
  const intlLocale = locale === 'ar' ? 'ar-IL' : 'en-US'

  const student = await payload.findByID({
    collection: STUDENTS_COLLECTION,
    id: studentId,
    depth: 0,
    overrideAccess: true,
  }).catch(() => null)

  if (!student) notFound()

  const progressRows = await payload.find({
    collection: LESSON_PROGRESS_COLLECTION,
    where: { student: { equals: studentId } },
    sort: '-lastWatchedAt',
    limit: 12,
    depth: 1,
    overrideAccess: true,
  })

  const [enrollments, orders] = await Promise.all([
    payload.find({
      collection: ENROLLMENTS_COLLECTION,
      where: { student: { equals: studentId } },
      sort: '-createdAt',
      limit: 20,
      depth: 1,
      overrideAccess: true,
    }),
    payload.find({
      collection: ORDERS_COLLECTION,
      where: { student: { equals: studentId } },
      sort: '-createdAt',
      limit: 20,
      depth: 0,
      overrideAccess: true,
    }),
  ])

  return (
    <>
      <PageHeading
        title={`${student.firstName} ${student.lastName}`}
        lead={student.email}
        actions={
          <>
            <Link href="/os/enrollments" className="aos-btn aos-btn--sm">
              {t(locale, 'grantAccess')}
            </Link>
            <Link href="/os/students" className="aos-btn aos-btn--ghost aos-btn--sm">
              ←
            </Link>
          </>
        }
      />
      <section className="aos-card">
        <StatusBadge tone={student.accountStatus === 'active' ? 'ok' : 'warn'}>
          {student.accountStatus === 'active' ? t(locale, 'active') : t(locale, 'suspended')}
        </StatusBadge>
        <p style={{ margin: '0.5rem 0' }}>
          {locale === 'ar' ? 'تاريخ التسجيل:' : 'Registered:'} {formatDateTime(student.createdAt, intlLocale)}
        </p>
        <StudentAccountActions studentId={student.id} accountStatus={student.accountStatus} locale={locale} />
      </section>

      <section className="aos-card">
        <h2 className="aos-h1" style={{ fontSize: '1.05rem' }}>
          {t(locale, 'navEnrollments')}
        </h2>
        <div className="aos-table-wrap">
          <table className="aos-table">
            <thead>
              <tr>
                <th>{locale === 'ar' ? 'الكورس' : 'Course'}</th>
                <th>{locale === 'ar' ? 'الحالة' : 'Status'}</th>
                <th>{locale === 'ar' ? 'المصدر' : 'Source'}</th>
                <th>{locale === 'ar' ? 'البداية' : 'Starts'}</th>
                <th>{locale === 'ar' ? 'الانتهاء' : 'Expires'}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {enrollments.docs.map((e) => {
                const course = typeof e.course === 'object' ? e.course : null
                return (
                  <tr key={e.id}>
                    <td>{course?.slug ?? String(e.course)}</td>
                    <td>
                      <StatusBadge tone={e.status === 'active' ? 'ok' : 'muted'}>{e.status}</StatusBadge>
                    </td>
                    <td>{e.source}</td>
                    <td>{formatDateTime(e.startsAt, intlLocale)}</td>
                    <td>{e.expiresAt ? formatDateTime(e.expiresAt, intlLocale) : locale === 'ar' ? 'مدى الحياة' : 'Lifetime'}</td>
                    <td>
                      {e.status === 'active' ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                          <EnrollmentExtendForm enrollmentId={e.id} locale={locale} currentExpires={e.expiresAt} />
                          <EnrollmentRevokeButton enrollmentId={e.id} locale={locale} />
                        </div>
                      ) : null}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="aos-card">
        <h2 className="aos-h1" style={{ fontSize: '1.05rem' }}>
          {t(locale, 'navLearningProgress')}
        </h2>
        {!progressRows.docs.length ? (
          <p>{locale === 'ar' ? 'لا يوجد نشاط تعلّم مسجّل بعد.' : 'No recorded learning activity yet.'}</p>
        ) : (
          <ul className="aos-list-plain">
            {progressRows.docs.map((row) => {
              const lesson = typeof row.lesson === 'object' ? row.lesson : null
              const course = typeof row.course === 'object' ? row.course : null
              return (
                <li key={row.id}>
                  {lesson?.title ?? String(row.lesson)} · {course?.slug ?? String(row.course)} ·{' '}
                  {row.completionStatus}
                  {row.lastWatchedAt
                    ? ` — ${formatDateTime(row.lastWatchedAt, intlLocale)}`
                    : ''}
                </li>
              )
            })}
          </ul>
        )}
        {enrollments.docs.length > 0 ? (
          <div style={{ marginTop: '1rem' }}>
            <h3 className="aos-h1" style={{ fontSize: '0.95rem' }}>
              {locale === 'ar' ? 'تقدّم الدورات' : 'Course progress'}
            </h3>
            <ul className="aos-list-plain">
              {(await Promise.all(
                enrollments.docs.slice(0, 5).map(async (e) => {
                  const course = typeof e.course === 'object' ? e.course : null
                  if (!course?.slug) return null
                  try {
                    const summary = await getCourseProgressSummary(payload, studentId, course.slug, locale)
                    return (
                      <li key={e.id}>
                        {course.title || course.slug}: {summary.completedLessonCount}/{summary.eligibleLessonCount}{' '}
                        {summary.percentComplete != null ? `(${summary.percentComplete}%)` : ''}
                      </li>
                    )
                  } catch {
                    return (
                      <li key={e.id}>
                        {course.title || course.slug}: {locale === 'ar' ? 'لا وصول نشط' : 'No active access'}
                      </li>
                    )
                  }
                }),
              )).filter(Boolean)}
            </ul>
          </div>
        ) : null}
      </section>

      <section className="aos-card">
        <h2 className="aos-h1" style={{ fontSize: '1.05rem' }}>
          {t(locale, 'navOrders')}
        </h2>
        <div className="aos-table-wrap">
          <table className="aos-table">
            <thead>
              <tr>
                <th>{locale === 'ar' ? 'المرجع' : 'Reference'}</th>
                <th>{locale === 'ar' ? 'الحالة' : 'Status'}</th>
              </tr>
            </thead>
            <tbody>
              {orders.docs.map((o) => (
                <tr key={o.id}>
                  <td>
                    <Link href={`/os/orders/${o.id}`}>{o.orderReference}</Link>
                  </td>
                  <td>
                    {o.orderStatus} / {o.paymentStatus}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}