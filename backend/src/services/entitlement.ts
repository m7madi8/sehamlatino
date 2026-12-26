import type { Payload } from 'payload'

import {
  getEffectiveEnrollmentStatus,
  hasLearningAccess,
  resolveEnrollmentExpiresAt,
  type EnrollmentTimestamps,
  type EffectiveEnrollmentStatus,
} from '@/lib/enrollment-lifecycle'
import type { AccessPolicySnapshot } from '@/lib/access-policy-snapshot'
import {
  COURSES_COLLECTION,
  ENROLLMENTS_COLLECTION,
  LESSONS_COLLECTION,
  STUDENTS_COLLECTION,
} from '@/lib/constants'
import type { CatalogLocale } from '@/lib/catalog-dto'
import { courseCoverForCatalog } from '@/lib/catalog-dto'
import type { Course, Enrollment, Lesson, Student } from '@/payload-types'

import { findEnrollmentsForStudent } from './enrollment-queries'
import { getCourseLessonStatsDetailed } from './catalog-stats'

export class EntitlementError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number = 403,
  ) {
    super(message)
  }
}

export type CourseEntitlement = {
  enrollment: Enrollment
  course: Course
  effectiveStatus: EffectiveEnrollmentStatus
  canLearn: boolean
}

export async function assertActiveStudent(student: Student | null): Promise<Student> {
  if (!student) throw new EntitlementError('Authentication required.', 'auth_required', 401)
  if (student.accountStatus === 'suspended') {
    throw new EntitlementError('Account is not active.', 'account_suspended', 403)
  }
  return student
}

export async function getStudentCourseEntitlement(
  payload: Payload,
  studentId: number,
  courseId: number,
  now = new Date(),
): Promise<CourseEntitlement | null> {
  const enrollment = await payload.find({
    collection: ENROLLMENTS_COLLECTION,
    where: {
      and: [{ student: { equals: studentId } }, { course: { equals: courseId } }],
    },
    sort: '-grantedAt',
    limit: 1,
    depth: 1,
    overrideAccess: true,
  })

  const row = enrollment.docs[0] as Enrollment | undefined
  if (!row) return null

  const course =
    typeof row.course === 'object' ? row.course : await payload.findByID({
        collection: COURSES_COLLECTION,
        id: row.course as number,
        overrideAccess: true,
      })

  if (!course) return null

  const effectiveStatus = getEffectiveEnrollmentStatus(
    {
      startsAt: row.startsAt,
      expiresAt: row.expiresAt,
      revokedAt: row.revokedAt,
      status: row.status as 'scheduled' | 'active' | 'expired' | 'revoked',
      accessPolicySnapshot: row.accessPolicySnapshot as AccessPolicySnapshot | null,
    },
    now,
  )

  return {
    enrollment: row,
    course: course as Course,
    effectiveStatus,
    canLearn: hasLearningAccess(effectiveStatus),
  }
}

export async function requireCourseEntitlement(
  payload: Payload,
  studentId: number,
  courseSlug: string,
  now = new Date(),
): Promise<CourseEntitlement> {
  const courses = await payload.find({
    collection: COURSES_COLLECTION,
    where: { slug: { equals: courseSlug.toLowerCase() } },
    limit: 1,
    overrideAccess: true,
  })
  const course = courses.docs[0] as Course | undefined
  if (!course) throw new EntitlementError('Course not found.', 'not_found', 404)

  const entitlement = await getStudentCourseEntitlement(payload, studentId, course.id, now)
  if (!entitlement) throw new EntitlementError('Enrollment required.', 'enrollment_required', 403)
  if (!entitlement.canLearn) {
    throw new EntitlementError('Course access is not active.', 'enrollment_inactive', 403)
  }
  return entitlement
}

export async function requireLessonEntitlement(
  payload: Payload,
  studentId: number,
  lessonId: number,
  now = new Date(),
): Promise<{ lesson: Lesson; course: Course; entitlement: CourseEntitlement }> {
  const lesson = await payload.findByID({
    collection: LESSONS_COLLECTION,
    id: lessonId,
    depth: 1,
    overrideAccess: true,
  })

  if (!lesson) throw new EntitlementError('Lesson not found.', 'not_found', 404)
  if (lesson.status !== 'published') {
    throw new EntitlementError('Lesson is not available.', 'lesson_unavailable', 403)
  }

  const courseId = typeof lesson.course === 'object' ? lesson.course.id : lesson.course
  const course =
    typeof lesson.course === 'object'
      ? lesson.course
      : await payload.findByID({ collection: COURSES_COLLECTION, id: courseId, overrideAccess: true })

  if (!course) throw new EntitlementError('Course not found.', 'not_found', 404)

  const entitlement = await getStudentCourseEntitlement(payload, studentId, courseId as number, now)
  if (!entitlement) {
    throw new EntitlementError('Enrollment required.', 'enrollment_required', 403)
  }
  if (!entitlement.canLearn) {
    throw new EntitlementError('Course access is not active.', 'enrollment_inactive', 403)
  }

  if (lesson.previewAllowed === true && !entitlement.canLearn) {
    // preview is public-catalog concern only — paid access still required for learning metadata
  }

  return { lesson: lesson as Lesson, course: course as Course, entitlement }
}

export async function getStudentLibrary(
  payload: Payload,
  studentId: number,
  locale: CatalogLocale,
  now = new Date(),
) {
  const enrollments = await findEnrollmentsForStudent(payload, studentId)

  const items = []
  for (const enrollment of enrollments) {
    const courseId =
      typeof enrollment.course === 'object'
        ? enrollment.course.id
        : (enrollment.course as number)
    const course = (await payload.findByID({
      collection: COURSES_COLLECTION,
      id: courseId,
      locale,
      fallbackLocale: locale === 'ar' ? 'en' : 'ar',
      depth: 1,
      overrideAccess: true,
    })) as Course | null

    if (!course) continue

    const stats = await getCourseLessonStatsDetailed(payload, course.id)
    const effectiveStatus = getEffectiveEnrollmentStatus(
      {
        startsAt: enrollment.startsAt,
        expiresAt: enrollment.expiresAt,
        revokedAt: enrollment.revokedAt,
        status: enrollment.status as 'scheduled' | 'active' | 'expired' | 'revoked',
        accessPolicySnapshot: enrollment.accessPolicySnapshot as AccessPolicySnapshot | null,
      },
      now,
    )
    const expiresAt = resolveEnrollmentExpiresAt(enrollment as EnrollmentTimestamps)

    // Keep naturally expired courses visible so customers can see their expiry
    // and the localized expired badge; only active rows grant learning access.
    if (effectiveStatus !== 'active' && effectiveStatus !== 'expired') continue

    items.push({
      enrollmentId: enrollment.id,
      effectiveStatus,
      learningAccessAvailable: hasLearningAccess(effectiveStatus),
      startsAt: enrollment.startsAt,
      expiresAt,
      revokedAt: enrollment.revokedAt ?? null,
      source: enrollment.source,
      course: {
        id: course.id,
        slug: course.slug,
        title: course.title,
        shortDescription: course.shortDescription,
        coverImage: courseCoverForCatalog(course),
        lessonCount: stats.lessonCount,
        totalDurationSeconds: stats.totalDurationSeconds,
        durationCompleteness: stats.durationCompleteness,
      },
    })
  }

  return items
}

export function learningPolicyNote(course: Course): string {
  if (course.status === 'coming_soon') {
    return 'Catalog coming-soon; learning requires an explicit administrative enrollment.'
  }
  if (course.visibility === 'private' || course.status === 'archived') {
    return 'Catalog hidden; existing enrollments retain learning access when active.'
  }
  return 'Public catalog visibility is separate from personal learning entitlements.'
}

export async function getStudentById(payload: Payload, studentId: number): Promise<Student | null> {
  try {
    return (await payload.findByID({
      collection: STUDENTS_COLLECTION,
      id: studentId,
      overrideAccess: true,
    })) as Student
  } catch {
    return null
  }
}
