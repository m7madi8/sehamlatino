import type { Payload } from 'payload'

import {
  COURSES_COLLECTION,
  ENROLLMENTS_COLLECTION,
  LESSON_PROGRESS_COLLECTION,
  LESSONS_COLLECTION,
  STUDENTS_COLLECTION,
} from '@/lib/constants'
import { NOTIFICATION_OUTBOX_COLLECTION } from '@/lib/gift-constants'
import { countPendingOrders, summarizeVerifiedRevenueByCurrency } from '@/services/financial-reporting'

export type OverviewMetrics = {
  activeStudents: number
  activeEnrollments: number
  publishedCourses: number
  lessonsVideoConfigured: number
  pendingOrders: number
  verifiedPayments: number
  revenueByCurrency: Awaited<ReturnType<typeof summarizeVerifiedRevenueByCurrency>>
  /** Outbox rows that were not delivered (failed, or no email provider configured). */
  undeliveredNotifications: number
  /** Published lessons whose video has not been verified with Bunny. */
  publishedLessonsUnverifiedVideo: number
  learning: {
    startedLearners: number
    completedLessonRecords: number
    activeLearners7d: number
  }
  recentAudit: {
    event: string
    createdAt: string
    actorId?: string | number | null
    subjectType?: string | null
  }[]
  recentEnrollments: {
    id: string | number
    createdAt: string
    status?: string | null
    source?: string | null
    studentId: number | null
    studentLabel: string
    courseLabel: string
  }[]
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000

function distinctStudents(docs: { student?: unknown }[]): number {
  const ids = new Set<string>()
  for (const row of docs) {
    const s = row.student
    const id = s && typeof s === 'object' && 'id' in s ? (s as { id: unknown }).id : s
    if (id != null) ids.add(String(id))
  }
  return ids.size
}

export async function loadOverviewMetrics(payload: Payload): Promise<OverviewMetrics> {
  const since = new Date(Date.now() - SEVEN_DAYS_MS).toISOString()

  const [
    activeStudents,
    activeEnrollments,
    publishedCourses,
    lessonsConfigured,
    pendingOrders,
    verifiedPayments,
    revenue,
    undelivered,
    unverifiedVideo,
    startedProgress,
    completedLessons,
    recentProgress,
    audit,
    recentEnrollments,
  ] = await Promise.all([
    payload.count({
      collection: STUDENTS_COLLECTION,
      where: { accountStatus: { equals: 'active' } },
      overrideAccess: true,
    }),
    payload.count({
      collection: ENROLLMENTS_COLLECTION,
      where: { status: { equals: 'active' } },
      overrideAccess: true,
    }),
    payload.count({
      collection: COURSES_COLLECTION,
      where: { status: { equals: 'published' } },
      overrideAccess: true,
    }),
    payload.count({
      collection: LESSONS_COLLECTION,
      where: { videoConfigurationStatus: { equals: 'configured' } },
      overrideAccess: true,
    }),
    countPendingOrders(payload),
    payload.count({
      collection: 'payments',
      where: { verificationStatus: { equals: 'verified' } },
      overrideAccess: true,
    }),
    summarizeVerifiedRevenueByCurrency(payload),
    payload.count({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: { status: { in: ['failed', 'not_configured'] } },
      overrideAccess: true,
    }),
    payload.count({
      collection: LESSONS_COLLECTION,
      where: {
        and: [
          { status: { equals: 'published' } },
          {
            or: [
              { videoVerificationStatus: { not_equals: 'verified' } },
              { videoVerificationStatus: { exists: false } },
            ],
          },
        ],
      },
      overrideAccess: true,
    }),
    payload.find({
      collection: LESSON_PROGRESS_COLLECTION,
      where: { completionStatus: { not_equals: 'not_started' } },
      limit: 5000,
      depth: 0,
      select: { student: true },
      overrideAccess: true,
    }),
    payload.count({
      collection: LESSON_PROGRESS_COLLECTION,
      where: { completionStatus: { equals: 'completed' } },
      overrideAccess: true,
    }),
    payload.find({
      collection: LESSON_PROGRESS_COLLECTION,
      where: { lastWatchedAt: { greater_than: since } },
      limit: 5000,
      depth: 0,
      select: { student: true },
      overrideAccess: true,
    }),
    payload.find({
      collection: 'security-audit-logs',
      sort: '-createdAt',
      limit: 8,
      depth: 0,
      overrideAccess: true,
    }),
    payload.find({
      collection: ENROLLMENTS_COLLECTION,
      sort: '-createdAt',
      limit: 6,
      depth: 1,
      overrideAccess: true,
    }),
  ])

  return {
    activeStudents: activeStudents.totalDocs,
    activeEnrollments: activeEnrollments.totalDocs,
    publishedCourses: publishedCourses.totalDocs,
    lessonsVideoConfigured: lessonsConfigured.totalDocs,
    pendingOrders,
    verifiedPayments: verifiedPayments.totalDocs,
    revenueByCurrency: revenue,
    undeliveredNotifications: undelivered.totalDocs,
    publishedLessonsUnverifiedVideo: unverifiedVideo.totalDocs,
    learning: {
      startedLearners: distinctStudents(startedProgress.docs),
      completedLessonRecords: completedLessons.totalDocs,
      activeLearners7d: distinctStudents(recentProgress.docs),
    },
    recentAudit: audit.docs.map((row) => ({
      event: row.event,
      createdAt: row.createdAt,
      actorId: row.actorId,
      subjectType: row.subjectType,
    })),
    recentEnrollments: recentEnrollments.docs.map((row) => {
      const student = row.student
      const course = row.course
      const studentObj = student && typeof student === 'object' ? student : null
      const studentLabel = studentObj
        ? [studentObj.firstName, studentObj.lastName].filter(Boolean).join(' ') || studentObj.email || String(row.id)
        : '—'
      const courseLabel =
        course && typeof course === 'object' ? course.title || course.slug || String(course.id) : '—'
      return {
        id: row.id,
        createdAt: row.createdAt,
        status: row.status,
        source: row.source,
        studentId: studentObj ? studentObj.id : typeof student === 'number' ? student : null,
        studentLabel,
        courseLabel,
      }
    }),
  }
}
