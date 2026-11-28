import type { Payload } from 'payload'

import { COURSES_COLLECTION, ENROLLMENTS_COLLECTION, LESSONS_COLLECTION, STUDENTS_COLLECTION } from '@/lib/constants'
import { countPendingOrders, summarizeVerifiedRevenueByCurrency } from '@/services/financial-reporting'

export type OverviewMetrics = {
  activeStudents: number
  activeEnrollments: number
  publishedCourses: number
  lessonsVideoConfigured: number
  pendingOrders: number
  verifiedPayments: number
  revenueByCurrency: Awaited<ReturnType<typeof summarizeVerifiedRevenueByCurrency>>
  recentAudit: { event: string; createdAt: string; actorId?: string | number | null }[]
  recentEnrollments: {
    id: string | number
    createdAt: string
    status?: string | null
    studentLabel: string
    courseLabel: string
  }[]
}

export async function loadOverviewMetrics(payload: Payload): Promise<OverviewMetrics> {
  const [
    activeStudents,
    activeEnrollments,
    publishedCourses,
    lessonsConfigured,
    pendingOrders,
    verifiedPayments,
    revenue,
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
    recentAudit: audit.docs.map((row) => ({
      event: row.event,
      createdAt: row.createdAt,
      actorId: row.actorId,
    })),
    recentEnrollments: recentEnrollments.docs.map((row) => {
      const student = row.student
      const course = row.course
      const studentLabel =
        student && typeof student === 'object'
          ? [student.firstName, student.lastName].filter(Boolean).join(' ') || student.email || String(row.id)
          : '—'
      const courseLabel =
        course && typeof course === 'object' ? course.title || course.slug || String(course.id) : '—'
      return {
        id: row.id,
        createdAt: row.createdAt,
        status: row.status,
        studentLabel,
        courseLabel,
      }
    }),
  }
}