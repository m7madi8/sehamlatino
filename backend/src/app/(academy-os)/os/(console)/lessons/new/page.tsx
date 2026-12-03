import { notFound } from 'next/navigation'

import { requireAdminSession } from '@/academy-os/auth/session'
import { LessonEditor } from '@/academy-os/components/LessonEditor'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { t } from '@/academy-os/i18n/messages'
import { nextLessonSortOrder } from '@/academy-os/lib/load-lesson-editor'
import { COURSES_COLLECTION } from '@/lib/constants'

type SearchParams = Promise<{ courseId?: string }>

export default async function NewLessonPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const courseId = Number(sp.courseId)
  if (!Number.isFinite(courseId)) notFound()

  const { payload, locale } = await requireAdminSession()
  const course = await payload
    .findByID({ collection: COURSES_COLLECTION, id: courseId, depth: 0, locale, overrideAccess: true })
    .catch(() => null)
  if (!course) notFound()

  const sortOrder = await nextLessonSortOrder(payload, courseId)

  return (
    <>
      <PageHeader
        back={{ href: `/os/courses/${courseId}/edit`, label: course.title || t(locale, 'navCourses') }}
        title={t(locale, 'newLesson')}
      />
      <LessonEditor
        locale={locale}
        lessonId={null}
        courseId={courseId}
        initial={{
          courseId,
          sortOrder,
          status: 'draft',
          previewAllowed: false,
          durationSeconds: null,
          bunnyVideoId: '',
          bunnyLibraryId: '',
          thumbnailId: null,
          contentAr: { title: '', description: '' },
          contentEn: { title: '', description: '' },
        }}
      />
    </>
  )
}
