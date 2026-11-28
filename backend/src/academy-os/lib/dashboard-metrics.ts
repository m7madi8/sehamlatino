import type { Payload } from 'payload'

import { COURSES_COLLECTION, ENROLLMENTS_COLLECTION, LESSONS_COLLECTION, STUDENTS_COLLECTION } from '@/lib/constants'
import { countPendingOrders, summarizeVerifiedRevenueByCurrency } from '@/services/financial-reporting'

export type OverviewMetrics = {
  activeStudents: number
  activeEnrollments: number
  publishedCourses: number
  lessonsVideoConfigured: number
  pendingOrders: number
  revenueByCurrency: Awaited<ReturnType<typeof summarizeVerifiedRevenueByCurrency>>
  recentAudit: { event: string; createdAt: string; actorId?: string | number | null }[]
}

export async function loadOverviewMetrics(payload: Payload): Promise<OverviewMetrics> {
  const [activeStudents, activeEnrollments, publishedCourses, lessonsConfigured, pendingOrders, revenue, audit] =
    await Promise.all([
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
      summarizeVerifiedRevenueByCurrency(payload),
      payload.find({
        collection: 'security-audit-logs',
        sort: '-createdAt',
        limit: 8,
        depth: 0,
        overrideAccess: true,
      }),
    ])

  return {
    activeStudents: activeStudents.totalDocs,
    activeEnrollments: activeEnrollments.totalDocs,
    publishedCourses: publishedCourses.totalDocs,
    lessonsVideoConfigured: lessonsConfigured.totalDocs,
    pendingOrders,
    revenueByCurrency: revenue,
    recentAudit: audit.docs.map((row) => ({
      event: row.event,
      createdAt: row.createdAt,
      actorId: row.actorId,
    })),
  }
}