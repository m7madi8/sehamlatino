import { notFound } from 'next/navigation'

import { requireAdminSession } from '@/academy-os/auth/session'
import { LessonEditor } from '@/academy-os/components/LessonEditor'
import { PageHeader } from '@/academy-os/components/ui/PageHeader'
import { EnumBadge } from '@/academy-os/components/ui/StatusBadge'
import { t } from '@/academy-os/i18n/messages'
import { loadLessonEditorState } from '@/academy-os/lib/load-lesson-editor'
import { COURSES_COLLECTION, LESSONS_COLLECTION } from '@/lib/constants'

type Params = Promise<{ id: string }>

export default async function EditLessonPage({ params }: { params: Params }) {
  const lessonId = Number((await params).id)
  if (!Number.isFinite(lessonId)) notFound()

  const { payload, locale } = await requireAdminSession()

  const lesson = await payload
    .findByID({ collection: LESSONS_COLLECTION, id: lessonId, depth: 0, locale, overrideAccess: true })
    .catch(() => null)
  if (!lesson) notFound()

  const initial = await loadLessonEditorState(payload, lessonId)
  const courseId = initial.courseId
  const course = await payload
    .findByID({ collection: COURSES_COLLECTION, id: courseId, depth: 0, locale, overrideAccess: true })
    .catch(() => null)

  return (
    <>
      <PageHeader
        back={{ href: `/os/courses/${courseId}/edit`, label: course?.title || t(locale, 'navCourses') }}
        title={
          <>
            <span className="os-muted os-num">{lesson.sortOrder}. </span>
            {lesson.title || initial.contentAr.title}
          </>
        }
        meta={
          <>
            <EnumBadge domain="lessonStatus" value={lesson.status} locale={locale} />
            <EnumBadge domain="videoVerification" value={lesson.videoVerificationStatus} locale={locale} />
          </>
        }
      />
      <LessonEditor
        locale={locale}
        lessonId={lessonId}
        courseId={courseId}
        initial={initial}
        videoMeta={{
          configurationStatus: lesson.videoConfigurationStatus ?? undefined,
          verificationStatus: lesson.videoVerificationStatus ?? undefined,
          durationSeconds: lesson.durationSeconds,
        }}
      />
    </>
  )
}
