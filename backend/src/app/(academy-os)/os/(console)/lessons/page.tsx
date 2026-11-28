import Link from 'next/link'

import { requireAdminSession } from '@/academy-os/auth/session'
import { EmptyState } from '@/academy-os/components/EmptyState'
import { ListPagination } from '@/academy-os/components/ListPagination'
import { PageHeading } from '@/academy-os/components/PageHeading'
import { StatusBadge } from '@/academy-os/components/StatusBadge'
import { parsePageParam } from '@/academy-os/lib/pagination'
import { t } from '@/academy-os/i18n/messages'
import { LESSONS_COLLECTION } from '@/lib/constants'

const LIMIT = 30

type SearchParams = Promise<{ page?: string }>

export default async function LessonsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { payload, locale } = await requireAdminSession()
  const page = parsePageParam(sp.page)

  const result = await payload.find({
    collection: LESSONS_COLLECTION,
    limit: LIMIT,
    page,
    sort: 'sortOrder',
    depth: 1,
    locale,
    overrideAccess: true,
  })

  return (
    <>
      <PageHeading
        title={t(locale, 'navLessons')}
        actions={
          <Link href="/os/courses" className="aos-btn aos-btn--sm">
            {locale === 'ar' ? 'اختيار كورس' : 'Pick a course'}
          </Link>
        }
      />
      {result.docs.length === 0 ? (
        <EmptyState message={t(locale, 'empty')} />
      ) : (
        <div className="aos-table-wrap">
          <table className="aos-table">
            <thead>
              <tr>
                <th>{locale === 'ar' ? 'الدرس' : 'Lesson'}</th>
                <th>{locale === 'ar' ? 'الكورس' : 'Course'}</th>
                <th>#</th>
                <th>{locale === 'ar' ? 'الفيديو' : 'Video'}</th>
                <th>{locale === 'ar' ? 'التحقق' : 'Verification'}</th>
              </tr>
            </thead>
            <tbody>
              {result.docs.map((lesson) => {
                const course = typeof lesson.course === 'object' ? lesson.course : null
                return (
                  <tr key={lesson.id}>
                    <td>
                      <Link href={`/os/lessons/${lesson.id}/edit`}>{lesson.title}</Link>
                    </td>
                    <td>{course ? <Link href={`/os/courses/${course.id}`}>{course.slug}</Link> : '—'}</td>
                    <td>{lesson.sortOrder}</td>
                    <td>
                      <StatusBadge tone={lesson.videoConfigurationStatus === 'configured' ? 'ok' : 'warn'}>
                        {lesson.videoConfigurationStatus ?? 'unconfigured'}
                      </StatusBadge>
                    </td>
                    <td>{lesson.videoVerificationStatus ?? '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <ListPagination basePath="/os/lessons" page={page} totalPages={result.totalPages} />
    </>
  )
}