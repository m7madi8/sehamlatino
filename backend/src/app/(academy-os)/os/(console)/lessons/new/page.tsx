import Link from 'next/link'
import { notFound } from 'next/navigation'

import { requireAdminSession } from '@/academy-os/auth/session'
import { LessonEditor } from '@/academy-os/components/LessonEditor'
import { PageHeading } from '@/academy-os/components/PageHeading'
import { nextLessonSortOrder } from '@/academy-os/lib/load-lesson-editor'
import { t } from '@/academy-os/i18n/messages'
import { COURSES_COLLECTION } from '@/lib/constants'

type SearchParams = Promise<{ courseId?: string }>

export default async function NewLessonPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const courseId = Number(sp.courseId)
  if (!Number.isFinite(courseId)) notFound()

  const { payload, locale } = await requireAdminSession()
  const course = await payload.findByID({
    collection: COURSES_COLLECTION,
    id: courseId,
    depth: 0,
    locale,
    overrideAccess: true,
  })

  const sortOrder = await nextLessonSortOrder(payload, courseId)

  return (
    <>
      <PageHeading
        title={locale === 'ar' ? 'درس جديد' : 'New lesson'}
        lead={course.title}
        actions={
          <Link href={`/os/courses/${courseId}/edit`} className="aos-btn aos-btn--ghost aos-btn--sm">
            ←
          </Link>
        }
      />
      <LessonEditor
        locale={locale}
        lessonId={null}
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