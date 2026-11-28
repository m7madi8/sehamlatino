import { notFound } from 'next/navigation'

import { requireAdminSession } from '@/academy-os/auth/session'
import { CourseEditor } from '@/academy-os/components/CourseEditor'
import { PageHeading } from '@/academy-os/components/PageHeading'
import { listCourseLessons, loadCourseEditorState } from '@/academy-os/lib/load-course-editor'
import { t } from '@/academy-os/i18n/messages'
import { COURSES_COLLECTION } from '@/lib/constants'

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

  const cover =
    typeof course.coverImage === 'object' && course.coverImage
      ? (course.coverImage.thumbnailURL ?? course.coverImage.url)
      : null

  return (
    <>
      <PageHeading title={course.title} lead={course.slug} />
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