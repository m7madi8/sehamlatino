import { unstable_cache } from 'next/cache'
import type { Payload } from 'payload'

import type { NavBadges } from '@/academy-os/config/navigation'
import { REGISTRATION_REQUESTS_COLLECTION } from '@/lib/constants'
import {
  COURSES_COLLECTION,
  ENROLLMENTS_COLLECTION,
  LESSON_PROGRESS_COLLECTION,
  LESSONS_COLLECTION,
  ORDERS_COLLECTION,
  PRIVATE_LESSON_REQUESTS_COLLECTION,
  STUDENTS_COLLECTION,
} from '@/lib/constants'
import { getPayloadInstance } from '@/lib/payload-proxy'
import { NOTIFICATION_OUTBOX_COLLECTION } from '@/lib/gift-constants'
import {
  countPendingOrders,
  listPendingPaymentsFollowUp,
  summarizeVerifiedRevenueByCurrency,
  type PendingPaymentFollowUp,
} from '@/services/financial-reporting'
import { countHypPaymentsRequiringStaffReview } from '@/services/hyp-payment-review-queue'

const PLR_ACTION_STATUSES = ['new', 'under_review', 'contacted'] as const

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
  pendingPrivateLessons: number
  privateLessonQueue: {
    id: string | number
    reference: string
    customer: string
    whatsappE164: string
    status: string
    createdAt: string
  }[]
  orderQueue: {
    id: string | number
    reference: string
    customer: string
    status: string
    paymentStatus?: string | null
    createdAt: string
    totalMinor: number
    currency: string
  }[]
  paymentFollowUp: PendingPaymentFollowUp[]
  /** Stale or inconsistent Hyp attempts — staff review only; never auto-paid. */
  hypPaymentsNeedingReview: number
}

export async function loadNavBadges(payload: Payload): Promise<NavBadges> {
  const [privateLessons, registrationRequests, notifications, orders, payments] = await Promise.all([
    payload.count({
      collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
      where: { status: { in: [...PLR_ACTION_STATUSES] } },
      overrideAccess: true,
    }),
    payload.count({
      collection: REGISTRATION_REQUESTS_COLLECTION,
      where: { status: { in: ['new', 'under_review'] } },
      overrideAccess: true,
    }),
    payload.count({
      collection: NOTIFICATION_OUTBOX_COLLECTION,
      where: { status: { in: ['failed', 'not_configured'] } },
      overrideAccess: true,
    }),
    countPendingOrders(payload),
    countHypPaymentsRequiringStaffReview(payload, 2),
  ])

  return {
    privateLessons: privateLessons.totalDocs,
    registrationRequests: registrationRequests.totalDocs,
    notifications: notifications.totalDocs,
    orders,
    payments,
  }
}

/** Shared staff counts — short TTL so chrome does not wait on four live queries per click. */
export const loadNavBadgesCached = unstable_cache(
  async (): Promise<NavBadges> => {
    const payload = await getPayloadInstance()
    return loadNavBadges(payload)
  },
  ['academy-os-nav-badges'],
  { revalidate: 15 },
)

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
    privateLessonQueue,
    orderQueue,
    paymentFollowUp,
    pendingPrivateLessons,
    hypPaymentsNeedingReview,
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
    payload.find({
      collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
      where: { status: { in: [...PLR_ACTION_STATUSES] } },
      sort: '-createdAt',
      limit: 6,
      depth: 0,
      overrideAccess: true,
    }),
    payload.find({
      collection: ORDERS_COLLECTION,
      where: { orderStatus: { equals: 'pending' } },
      sort: '-createdAt',
      limit: 6,
      depth: 1,
      overrideAccess: true,
    }),
    listPendingPaymentsFollowUp(payload, 6),
    payload.count({
      collection: PRIVATE_LESSON_REQUESTS_COLLECTION,
      where: { status: { in: [...PLR_ACTION_STATUSES] } },
      overrideAccess: true,
    }),
    countHypPaymentsRequiringStaffReview(payload, 2),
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
    pendingPrivateLessons: pendingPrivateLessons.totalDocs,
    privateLessonQueue: privateLessonQueue.docs.map((row) => ({
      id: row.id,
      reference: row.requestReference,
      customer: row.fullName || row.email,
      whatsappE164: row.whatsappE164,
      status: row.status,
      createdAt: row.createdAt,
    })),
    orderQueue: orderQueue.docs.map((row) => {
      const student = typeof row.student === 'object' ? row.student : null
      const customer = student
        ? [student.firstName, student.lastName].filter(Boolean).join(' ') || student.email
        : '—'
      return {
        id: row.id,
        reference: row.orderReference,
        customer,
        status: row.orderStatus,
        paymentStatus: row.paymentStatus,
        createdAt: row.createdAt,
        totalMinor: row.totalMinor,
        currency: row.currency,
      }
    }),
    paymentFollowUp,
    hypPaymentsNeedingReview,
  }
}
