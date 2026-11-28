import Link from 'next/link'
import { notFound } from 'next/navigation'

import { requireAdminSession } from '@/academy-os/auth/session'
import { LessonEditor } from '@/academy-os/components/LessonEditor'
import { PageHeading } from '@/academy-os/components/PageHeading'
import { loadLessonEditorState } from '@/academy-os/lib/load-lesson-editor'
import { LESSONS_COLLECTION } from '@/lib/constants'

type Params = Promise<{ id: string }>

export default async function EditLessonPage({ params }: { params: Params }) {
  const lessonId = Number((await params).id)
  if (!Number.isFinite(lessonId)) notFound()

  const { payload, locale } = await requireAdminSession()

  const lesson = await payload
    .findByID({ collection: LESSONS_COLLECTION, id: lessonId, depth: 0, locale: 'ar', overrideAccess: true })
    .catch(() => null)
  if (!lesson) notFound()

  const initial = await loadLessonEditorState(payload, lessonId)
  const courseId = initial.courseId

  return (
    <>
      <PageHeading
        title={lesson.title}
        actions={
          <Link href={`/os/courses/${courseId}/edit`} className="aos-btn aos-btn--ghost aos-btn--sm">
            ←
          </Link>
        }
      />
      <LessonEditor
        locale={locale}
        lessonId={lessonId}
        courseId={courseId}
        initial={initial}
        videoMeta={{
          verificationStatus: lesson.videoVerificationStatus ?? undefined,
          durationSeconds: lesson.durationSeconds,
        }}
      />
    </>
  )
}