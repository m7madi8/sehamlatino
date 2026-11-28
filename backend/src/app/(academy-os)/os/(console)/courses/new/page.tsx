import { requireAdminSession } from '@/academy-os/auth/session'
import { CourseEditor } from '@/academy-os/components/CourseEditor'
import { PageHeading } from '@/academy-os/components/PageHeading'
import { emptyCourseEditorInput, nextCourseSortOrder } from '@/academy-os/lib/load-course-editor'
import { t } from '@/academy-os/i18n/messages'

export default async function NewCoursePage() {
  const { payload, locale } = await requireAdminSession()
  const initial = emptyCourseEditorInput()
  initial.sortOrder = await nextCourseSortOrder(payload)

  return (
    <>
      <PageHeading title={locale === 'ar' ? 'كورس جديد' : 'New course'} lead={t(locale, 'navCourses')} />
      <CourseEditor locale={locale} courseId={null} initial={initial} />
    </>
  )
}