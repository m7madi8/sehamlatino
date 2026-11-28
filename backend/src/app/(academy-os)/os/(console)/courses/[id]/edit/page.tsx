import { notFound } from 'next/navigation'

import { requireAdminSession } from '@/academy-os/auth/session'
import { CourseEditor } from '@/academy-os/components/CourseEditor'
import { PageHeading } from '@/academy-os/components/PageHeading'
import { listCourseLessons, loadCourseEditorState } from '@/academy-os/lib/load-course-editor'
import { t } from '@/academy-os/i18n/messages'
import { COURSES_COLLECTION, ENROLLMENTS_COLLECTION, LESSON_PROGRESS_COLLECTION, LESSONS_COLLECTION } from '@/lib/constants'

type Params = Promise<{ id: string }>

export default async function EditCoursePage({ params }: { params: Params }) {
  const courseId = Number((await params).id)
  if (!Number.isFinite(courseId)) notFound()

  const { payload, locale } = await requireAdminSession()

  const course = await payload
    .findByID({ collection: COURSES_COLLECTION, id: courseId, depth: 1, locale: 'ar', overrideAccess: true })
    .catch(() => null)
  if (!course) notFound()

  const initial = await loadCourseEditorState(payload, courseId)
  const lessonsResult = await listCourseLessons(payload, courseId)

  const publishedLessonIds = (
    await payload.find({
      collection: LESSONS_COLLECTION,
      where: { and: [{ course: { equals: courseId } }, { status: { equals: 'published' } }] },
      limit: 500,
      depth: 0,
      overrideAccess: true,
    })
  ).docs.map((l) => l.id)

  const enrolledStudents = await payload.count({
    collection: ENROLLMENTS_COLLECTION,
    where: { and: [{ course: { equals: courseId } }, { status: { equals: 'active' } }] },
    overrideAccess: true,
  })

  const completedRows =
    publishedLessonIds.length > 0
      ? await payload.count({
          collection: LESSON_PROGRESS_COLLECTION,
          where: {
            and: [
              { course: { equals: courseId } },
              { lesson: { in: publishedLessonIds } },
              { completionStatus: { equals: 'completed' } },
            ],
          },
          overrideAccess: true,
        })
      : { totalDocs: 0 }

  const startedRows =
    publishedLessonIds.length > 0
      ? await payload.count({
          collection: LESSON_PROGRESS_COLLECTION,
          where: {
            and: [
              { course: { equals: courseId } },
              { completionStatus: { not_equals: 'not_started' } },
            ],
          },
          overrideAccess: true,
        })
      : { totalDocs: 0 }

  const cover =
    typeof course.coverImage === 'object' && course.coverImage
      ? (course.coverImage.thumbnailURL ?? course.coverImage.url)
      : null

  return (
    <>
      <PageHeading title={course.title} lead={course.slug} />
      <section className="aos-card" style={{ marginBottom: '1rem' }}>
        <h2 className="aos-h1" style={{ fontSize: '1rem' }}>
          {locale === 'ar' ? 'أداء التعلّم' : 'Learning performance'}
        </h2>
        <ul className="aos-list-plain">
          <li>
            {locale === 'ar' ? 'مسجّلات نشطة:' : 'Active enrollments:'} {enrolledStudents.totalDocs}
          </li>
          <li>
            {locale === 'ar' ? 'سجلات بدأت التعلّم:' : 'Started-lesson records:'} {startedRows.totalDocs}
          </li>
          <li>
            {locale === 'ar' ? 'دروس مكتملة (سجلات):' : 'Completed lesson records:'}{' '}
            {completedRows.totalDocs}
          </li>
          <li>
            {locale === 'ar' ? 'دروس منشورة ضمن الحساب:' : 'Published lessons:'}{' '}
            {publishedLessonIds.length}
          </li>
        </ul>
      </section>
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
      />
    </>
  )
}