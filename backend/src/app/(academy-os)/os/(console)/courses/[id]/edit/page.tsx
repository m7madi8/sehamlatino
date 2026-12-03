import { notFound } from 'next/navigation'

import { requireAdminSession } from '@/academy-os/auth/session'
import { CourseEditor } from '@/academy-os/components/CourseEditor'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { SectionPanel } from '@/academy-os/components/ui/SectionPanel'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { intlLocale, t } from '@/academy-os/i18n/messages'
import { formatNumber } from '@/academy-os/lib/format'
import { listCourseLessons, loadCourseEditorState } from '@/academy-os/lib/load-course-editor'
import { COURSES_COLLECTION, ENROLLMENTS_COLLECTION, LESSON_PROGRESS_COLLECTION, LESSONS_COLLECTION } from '@/lib/constants'

type Params = Promise<{ id: string }>

export default async function EditCoursePage({ params }: { params: Params }) {
  const courseId = Number((await params).id)
  if (!Number.isFinite(courseId)) notFound()

  const { payload, locale } = await requireAdminSession()
  const intl = intlLocale(locale)

  const course = await payload
    .findByID({ collection: COURSES_COLLECTION, id: courseId, depth: 1, locale: 'ar', overrideAccess: true })
    .catch(() => null)
  if (!course) notFound()

  const [initial, lessonsResult, publishedLessons, enrolledStudents] = await Promise.all([
    loadCourseEditorState(payload, courseId),
    listCourseLessons(payload, courseId),
    payload.find({
      collection: LESSONS_COLLECTION,
      where: { and: [{ course: { equals: courseId } }, { status: { equals: 'published' } }] },
      limit: 500,
      depth: 0,
      overrideAccess: true,
    }),
    payload.count({
      collection: ENROLLMENTS_COLLECTION,
      where: { and: [{ course: { equals: courseId } }, { status: { equals: 'active' } }] },
      overrideAccess: true,
    }),
  ])
  const publishedLessonIds = publishedLessons.docs.map((l) => l.id)

  const [completedRows, startedRows] =
    publishedLessonIds.length > 0
      ? await Promise.all([
          payload.count({
            collection: LESSON_PROGRESS_COLLECTION,
            where: {
              and: [
                { course: { equals: courseId } },
                { lesson: { in: publishedLessonIds } },
                { completionStatus: { equals: 'completed' } },
              ],
            },
            overrideAccess: true,
          }),
          payload.count({
            collection: LESSON_PROGRESS_COLLECTION,
            where: { and: [{ course: { equals: courseId } }, { completionStatus: { not_equals: 'not_started' } }] },
            overrideAccess: true,
          }),
        ])
      : [{ totalDocs: 0 }, { totalDocs: 0 }]

  const cover =
    typeof course.coverImage === 'object' && course.coverImage
      ? (course.coverImage.thumbnailURL ?? course.coverImage.url)
      : null
  const nf = (n: number) => formatNumber(n, intl)
  const displayTitle = locale === 'en' && initial.contentEn.title ? initial.contentEn.title : course.title

  return (
    <>
      <PageHeader
        back={{ href: '/os/courses', label: t(locale, 'navCourses') }}
        title={displayTitle}
        meta={
          <>
            <EnumBadge domain="courseStatus" value={course.status} locale={locale} />
            <EnumBadge domain="courseVisibility" value={course.visibility} locale={locale} />
            <span className="os-muted os-mono os-ltr">/{course.slug}</span>
          </>
        }
      />
      <CourseEditor
        locale={locale}
        courseId={courseId}
        initial={initial}
        coverPreviewUrl={cover}
        lessons={lessonsResult.docs.map((l) => ({
          id: l.id,
          title: l.title,
          sortOrder: l.sortOrder,
          status: l.status,
        }))}
        aside={
          <SectionPanel title={t(locale, 'learningPerformance')}>
            <dl className="os-kv os-kv--compact">
              <dt>{t(locale, 'perfActiveEnrollments')}</dt>
              <dd className="os-num">{nf(enrolledStudents.totalDocs)}</dd>
              <dt>{t(locale, 'perfPublishedLessons')}</dt>
              <dd className="os-num">{nf(publishedLessonIds.length)}</dd>
              <dt>{t(locale, 'perfStartedRecords')}</dt>
              <dd className="os-num">{nf(startedRows.totalDocs)}</dd>
              <dt>{t(locale, 'perfCompletedRecords')}</dt>
              <dd className="os-num">{nf(completedRows.totalDocs)}</dd>
            </dl>
          </SectionPanel>
        }
      />
    </>
  )
}
