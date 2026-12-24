import { jsonError, jsonOk } from '@/lib/api-response'
import { parseCatalogLocale } from '@/lib/catalog-locale'
import { resolveStudentFromRequest } from '@/lib/academy-request'
import { getCourseLessonStatsDetailed } from '@/services/catalog-stats'
import {
  EntitlementError,
  assertActiveStudent,
  learningPolicyNote,
  requireCourseEntitlement,
} from '@/services/entitlement'
import { getPayloadInstance } from '@/lib/payload-proxy'
import { courseCoverForCatalog } from '@/lib/catalog-dto'
import { LESSONS_COLLECTION } from '@/lib/constants'
import { isLessonAssetPlayable } from '@/lib/lesson-asset-readiness'
import { findProgressRowsForCourse, lessonVideoRevision } from '@/services/learning-progress'
import { computeCoursePercentComplete, type ProgressCompletionStatus } from '@/lib/learning-progress-policy'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ slug: string }> }

export async function GET(request: Request, { params }: Params) {
  const { slug } = await params
  const locale = parseCatalogLocale(request)
  const payload = await getPayloadInstance()

  try {
    const student = await resolveStudentFromRequest(payload, request)
    await assertActiveStudent(student)

    const entitlement = await requireCourseEntitlement(payload, student!.id, slug)
    const duration = await getCourseLessonStatsDetailed(payload, entitlement.course.id)

    const lessons = await payload.find({
      collection: LESSONS_COLLECTION,
      locale,
      fallbackLocale: locale === 'ar' ? 'en' : 'ar',
      where: {
        and: [{ course: { equals: entitlement.course.id } }, { status: { equals: 'published' } }],
      },
      sort: 'sortOrder',
      limit: 200,
      depth: 0,
      overrideAccess: true,
    })

    const lessonDocs = lessons.docs
    const progressRows = await findProgressRowsForCourse(payload, student!.id, entitlement.course.id)
    const progressByLesson = new Map<number, ProgressCompletionStatus>()
    for (const lesson of lessonDocs) {
      const row = progressRows.get(lesson.id)
      progressByLesson.set(lesson.id, (row?.completionStatus as ProgressCompletionStatus) ?? 'not_started')
    }

  const completedCount = [...progressByLesson.values()].filter((s) => s === 'completed').length
    const eligible = lessonDocs.length
    const percentComplete = computeCoursePercentComplete(completedCount, eligible)

    return jsonOk(
      {
        locale,
        effectiveStatus: entitlement.effectiveStatus,
        learningAccessAvailable: true,
        policyNote: learningPolicyNote(entitlement.course),
        course: {
          id: entitlement.course.id,
          slug: entitlement.course.slug,
          title: entitlement.course.title,
          shortDescription: entitlement.course.shortDescription,
          coverImage: courseCoverForCatalog(entitlement.course),
          lessonCount: duration.lessonCount,
          totalDurationSeconds: duration.totalDurationSeconds,
          durationCompleteness: duration.durationCompleteness,
        },
        enrollment: {
          id: entitlement.enrollment.id,
          startsAt: entitlement.enrollment.startsAt,
          expiresAt: entitlement.enrollment.expiresAt ?? null,
        },
        courseProgress: {
          eligibleLessonCount: eligible,
          completedLessonCount: completedCount,
          percentComplete,
        },
        lessons: lessonDocs.map((lesson) => ({
          id: lesson.id,
          sortOrder: lesson.sortOrder,
          title: lesson.title,
          description: lesson.description,
          durationSeconds:
            typeof lesson.durationSeconds === 'number' && lesson.durationSeconds > 0
              ? lesson.durationSeconds
              : null,
          previewAllowed: lesson.previewAllowed === true,
          learningAccessAvailable: true,
          playable: isLessonAssetPlayable(lesson),
          videoConfigured: lesson.videoConfigured === true,
          videoRevision: lessonVideoRevision(lesson),
          completionStatus: progressByLesson.get(lesson.id) ?? 'not_started',
        })),
      },
      200,
      { 'Cache-Control': 'no-store, private' },
    )
  } catch (err) {
    if (err instanceof EntitlementError) {
      return jsonError(err.message, err.status, err.code)
    }
    throw err
  }
}