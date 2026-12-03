import { requireAdminSession } from '@/academy-os/auth/session'
import { CourseEditor } from '@/academy-os/components/CourseEditor'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { t } from '@/academy-os/i18n/messages'
import { emptyCourseEditorInput, nextCourseSortOrder } from '@/academy-os/lib/load-course-editor'

export default async function NewCoursePage() {
  const { payload, locale } = await requireAdminSession()
  const initial = emptyCourseEditorInput()
  initial.sortOrder = await nextCourseSortOrder(payload)

  return (
    <>
      <PageHeader back={{ href: '/os/courses', label: t(locale, 'navCourses') }} title={t(locale, 'newCourse')} />
      <CourseEditor locale={locale} courseId={null} initial={initial} />
    </>
  )
}
