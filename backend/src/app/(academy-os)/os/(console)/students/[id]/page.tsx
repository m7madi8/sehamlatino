import { KeyRound, PlayCircle } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { requireAdminSession } from '@/academy-os/auth/session'
import { EnrollmentExtendForm } from '@/academy-os/components/EnrollmentExtendForm'
import { EnrollmentRevokeButton } from '@/academy-os/components/EnrollmentGrantForm'
import { StudentAccountActions } from '@/academy-os/components/StudentAccountActions'
import { ButtonLink } from '@/academy-os/components/ui/Button'
import { DataTable } from '@/academy-os/components/ui/DataTable'
import { EmptyState } from '@/academy-os/components/ui/EmptyState'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { ProgressBar } from '@/academy-os/components/ui/ProgressBar'
import { SectionPanel } from '@/academy-os/components/ui/SectionPanel'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t, tf } from '@/academy-os/i18n/messages'
import { formatDate, formatDateTime, formatMinorAmount } from '@/academy-os/lib/format'
import { personInitials } from '@/academy-os/lib/initials'
import {
  loadPaymentsForStudent,
  loadPrivateLessonRequestsForStudent,
} from '@/academy-os/lib/commerce-os-queries'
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
  const intl = intlLocale(locale)

  const student = await payload
    .findByID({ collection: STUDENTS_COLLECTION, id: studentId, depth: 0, overrideAccess: true })
    .catch(() => null)
  if (!student) notFound()

  const [enrollments, orders, progressRows, paymentRows, privateLessons] = await Promise.all([
    payload.find({
      collection: ENROLLMENTS_COLLECTION,
      where: { student: { equals: studentId } },
      sort: '-createdAt',
      limit: 20,
      depth: 1,
      locale,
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
    payload.find({
      collection: LESSON_PROGRESS_COLLECTION,
      where: { student: { equals: studentId } },
      sort: '-lastWatchedAt',
      limit: 8,
      depth: 1,
      locale,
      overrideAccess: true,
    }),
    loadPaymentsForStudent(payload, studentId),
    loadPrivateLessonRequestsForStudent(payload, studentId, student.email),
  ])

  const courseProgress = (
    await Promise.all(
      enrollments.docs
        .filter((e) => e.status === 'active')
        .slice(0, 6)
        .map(async (e) => {
          const course = typeof e.course === 'object' ? e.course : null
          if (!course?.slug) return null
          try {
            const summary = await getCourseProgressSummary(payload, studentId, course.slug, locale)
            return { id: e.id, title: course.title || course.slug, summary }
          } catch {
            return { id: e.id, title: course.title || course.slug, summary: null }
          }
        }),
    )
  ).filter((row): row is NonNullable<typeof row> => row != null)

  const fullName = [student.firstName, student.lastName].filter(Boolean).join(' ') || student.email
  type Enrollment = (typeof enrollments.docs)[number]
  type Order = (typeof orders.docs)[number]
  type Payment = (typeof paymentRows.docs)[number]
  type Plr = (typeof privateLessons.docs)[number]

  return (
    <>
      <PageHeader
        back={{ href: '/os/students', label: t(locale, 'navStudents') }}
        title={
          <span className="os-profile">
            <span className="os-avatar os-avatar--lg" aria-hidden>
              {personInitials(student.firstName, student.lastName, student.email)}
            </span>
            <span>{fullName}</span>
          </span>
        }
        meta={
          <>
            <EnumBadge domain="accountStatus" value={student.accountStatus} locale={locale} />
            <span className="os-muted os-ltr">{student.email}</span>
          </>
        }
        actions={
          <ButtonLink href={`/os/students?tab=access&student=${student.id}`} variant="secondary">
            <KeyRound size={16} aria-hidden />
            {t(locale, 'grantAccess')}
          </ButtonLink>
        }
      />

      <div className="os-ops">
        <aside className="os-ops__aside os-stack">
          <SectionPanel title={t(locale, 'profileAccount')} priority>
            <div className="os-stack">
              <dl className="os-kv os-kv--stacked">
                <dt>{t(locale, 'email')}</dt>
                <dd className="os-ltr">{student.email}</dd>
                <dt>{t(locale, 'profilePhone')}</dt>
                <dd className="os-ltr">{student.phone || t(locale, 'notSet')}</dd>
                <dt>{t(locale, 'profileLastLogin')}</dt>
                <dd>
                  {student.lastLoginAt ? (
                    <time dateTime={student.lastLoginAt}>{formatDateTime(student.lastLoginAt, intl)}</time>
                  ) : (
                    t(locale, 'neverSignedIn')
                  )}
                </dd>
                <dt>{t(locale, 'registeredOn')}</dt>
                <dd>
                  <time dateTime={student.createdAt}>{formatDate(student.createdAt, intl)}</time>
                </dd>
                <dt>{t(locale, 'profileLanguage')}</dt>
                <dd>{student.preferredLanguage === 'en' ? t(locale, 'localeEn') : t(locale, 'localeAr')}</dd>
                <dt>{t(locale, 'profileGoogle')}</dt>
                <dd>{t(locale, student.googleSubject ? 'profileGoogleLinked' : 'profileGoogleNotLinked')}</dd>
              </dl>
              <hr className="os-divider" />
              <StudentAccountActions studentId={student.id} accountStatus={student.accountStatus} locale={locale} />
            </div>
          </SectionPanel>
        </aside>

        <div className="os-stack">
          <SectionPanel title={t(locale, 'profileAccess')} flush>
            {enrollments.docs.length === 0 ? (
              <EmptyState
                compact
                icon={KeyRound}
                title={t(locale, 'noAccessYet')}
                action={{ href: `/os/students?tab=access&student=${student.id}`, label: t(locale, 'grantAccess') }}
              />
            ) : (
              <DataTable<Enrollment>
                bare
                caption={t(locale, 'profileAccess')}
                rows={enrollments.docs}
                rowKey={(e) => e.id}
                columns={[
                  {
                    key: 'course',
                    header: t(locale, 'colCourse'),
                    primary: true,
                    render: (e) => {
                      const course = typeof e.course === 'object' ? e.course : null
                      return (
                        <span className="os-table__primary">
                          {course?.title || course?.slug || String(e.course)}
                          <span className="os-table__sub">
                            <EnumBadge domain="enrollmentSource" value={e.source} locale={locale} />
                          </span>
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
                            subject={`${fullName} — ${
                              typeof e.course === 'object' ? e.course.title || e.course.slug : String(e.course)
                            }`}
                          />
                        </span>
                      ) : null,
                  },
                ]}
              />
            )}
          </SectionPanel>

          <SectionPanel title={t(locale, 'profilePrivateLessons')} flush>
            {privateLessons.docs.length === 0 ? (
              <p className="os-panel__empty-line os-muted">{t(locale, 'paymentTimelineEmpty')}</p>
            ) : (
              <DataTable<Plr>
                bare
                caption={t(locale, 'profilePrivateLessons')}
                rows={privateLessons.docs}
                rowKey={(r) => r.id}
                columns={[
                  {
                    key: 'ref',
                    header: t(locale, 'colReference'),
                    primary: true,
                    render: (r) => (
                      <Link href={`/os/private-lessons/${r.id}`} className="os-table__primary os-mono">
                        {r.requestReference}
                      </Link>
                    ),
                  },
                  {
                    key: 'status',
                    header: t(locale, 'colStatus'),
                    render: (r) => (
                      <EnumBadge domain="privateLessonRequestStatus" value={r.status} locale={locale} />
                    ),
                  },
                  {
                    key: 'date',
                    header: t(locale, 'colDate'),
                    render: (r) => formatDate(r.createdAt, intl),
                  },
                ]}
              />
            )}
          </SectionPanel>

          <SectionPanel title={t(locale, 'profileOrders')} flush>
            {orders.docs.length === 0 ? (
              <p className="os-panel__empty-line os-muted">{t(locale, 'noOrdersYet')}</p>
            ) : (
              <DataTable<Order>
                bare
                caption={t(locale, 'profileOrders')}
                rows={orders.docs}
                rowKey={(o) => o.id}
                columns={[
                  {
                    key: 'ref',
                    header: t(locale, 'colReference'),
                    primary: true,
                    render: (o) => (
                      <Link href={`/os/orders/${o.id}`} className="os-table__primary os-mono">
                        {o.orderReference}
                      </Link>
                    ),
                  },
                  {
                    key: 'payment',
                    header: t(locale, 'colPaymentStatus'),
                    render: (o) => <EnumBadge domain="paymentStatus" value={o.paymentStatus} locale={locale} />,
                  },
                  {
                    key: 'total',
                    header: t(locale, 'colAmount'),
                    numeric: true,
                    render: (o) => formatMinorAmount(o.totalMinor, o.currency, intl),
                  },
                  {
                    key: 'date',
                    header: t(locale, 'colDate'),
                    nowrap: true,
                    render: (o) => formatDate(o.createdAt, intl),
                  },
                ]}
              />
            )}
          </SectionPanel>

          <SectionPanel title={t(locale, 'profilePayments')} flush>
            {paymentRows.docs.length === 0 ? (
              <p className="os-panel__empty-line os-muted">{t(locale, 'noPaymentsYet')}</p>
            ) : (
              <DataTable<Payment>
                bare
                caption={t(locale, 'profilePayments')}
                rows={paymentRows.docs}
                rowKey={(p) => p.id}
                columns={[
                  {
                    key: 'ref',
                    header: t(locale, 'colReference'),
                    primary: true,
                    render: (p) => (
                      <Link href={`/os/payments/${p.id}`} className="os-table__primary os-mono">
                        {p.providerTransactionReference || `#${p.id}`}
                      </Link>
                    ),
                  },
                  {
                    key: 'order',
                    header: t(locale, 'navOrders'),
                    render: (p) => {
                      const order = typeof p.order === 'object' ? p.order : null
                      return order ? (
                        <Link href={`/os/orders/${order.id}`} className="os-mono">
                          {order.orderReference}
                        </Link>
                      ) : (
                        '—'
                      )
                    },
                  },
                  {
                    key: 'verification',
                    header: t(locale, 'colVerification'),
                    render: (p) => (
                      <EnumBadge domain="paymentVerification" value={p.verificationStatus} locale={locale} />
                    ),
                  },
                  {
                    key: 'amount',
                    header: t(locale, 'colAmount'),
                    numeric: true,
                    render: (p) => formatMinorAmount(p.amountMinor, p.currency, intl),
                  },
                ]}
              />
            )}
          </SectionPanel>

          <SectionPanel title={t(locale, 'profileProgress')}>
            {courseProgress.length === 0 && progressRows.docs.length === 0 ? (
              <p className="os-muted">{t(locale, 'noProgressYet')}</p>
            ) : (
              <div className="os-stack">
                {courseProgress.length > 0 ? (
                  <div className="os-stack os-stack--sm">
                    <h3 className="os-form-section__title">{t(locale, 'courseProgressTitle')}</h3>
                    {courseProgress.map((row) => (
                      <div key={row.id} className="os-course-progress">
                        <p className="os-course-progress__title">{row.title}</p>
                        {row.summary ? (
                          <ProgressBar
                            value={row.summary.percentComplete}
                            label={row.title}
                            valueText={tf(locale, 'lessonsCompletedOf', {
                              done: row.summary.completedLessonCount,
                              total: row.summary.eligibleLessonCount,
                            })}
                          />
                        ) : (
                          <p className="os-muted">{t(locale, 'noActiveAccess')}</p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : null}
                {progressRows.docs.length > 0 ? (
                  <div className="os-stack os-stack--sm">
                    <h3 className="os-form-section__title">{t(locale, 'recentLessonsTitle')}</h3>
                    <ul className="os-feed os-feed--inset">
                      {progressRows.docs.map((row) => {
                        const lesson = typeof row.lesson === 'object' ? row.lesson : null
                        const course = typeof row.course === 'object' ? row.course : null
                        return (
                          <li key={row.id} className="os-feed__item">
                            <span className="os-feed__icon" aria-hidden>
                              <PlayCircle size={14} />
                            </span>
                            <div className="os-feed__body">
                              <p className="os-feed__title">{lesson?.title ?? String(row.lesson)}</p>
                              <p className="os-feed__meta">
                                {course?.title || course?.slug || ''}
                                {row.lastWatchedAt ? (
                                  <>
                                    {' · '}
                                    <time dateTime={row.lastWatchedAt}>{formatDateTime(row.lastWatchedAt, intl)}</time>
                                  </>
                                ) : null}
                              </p>
                            </div>
                            <EnumBadge domain="progressStatus" value={row.completionStatus} locale={locale} />
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                ) : null}
              </div>
            )}
          </SectionPanel>
        </div>
      </div>
    </>
  )
}
