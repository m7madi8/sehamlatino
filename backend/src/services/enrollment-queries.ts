import type { Payload } from 'payload'

import { getEffectiveEnrollmentStatus, type EnrollmentTimestamps } from '@/lib/enrollment-lifecycle'
import { ENROLLMENTS_COLLECTION } from '@/lib/constants'
import type { Enrollment } from '@/payload-types'

export async function findEnrollmentsForStudent(
  payload: Payload,
  studentId: number,
): Promise<Enrollment[]> {
  const result = await payload.find({
    collection: ENROLLMENTS_COLLECTION,
    where: { student: { equals: studentId } },
    limit: 200,
    depth: 1,
    sort: '-updatedAt',
    overrideAccess: true,
  })
  return result.docs as Enrollment[]
}

export async function findActiveEnrollmentForPair(
  payload: Payload,
  studentId: number,
  courseId: number,
): Promise<Enrollment | null> {
  const result = await payload.find({
    collection: ENROLLMENTS_COLLECTION,
    where: {
      and: [
        { student: { equals: studentId } },
        { course: { equals: courseId } },
        { status: { in: ['scheduled', 'active'] } },
      ],
    },
    limit: 5,
    overrideAccess: true,
  })

  const now = new Date()
  for (const row of result.docs) {
    const effective = getEffectiveEnrollmentStatus(row as unknown as EnrollmentTimestamps, now)
    if (effective === 'scheduled' || effective === 'active') return row as Enrollment
  }
  return null
}

export async function findEnrollmentForStudentCourse(
  payload: Payload,
  studentId: number,
  courseId: number,
): Promise<Enrollment | null> {
  const result = await payload.find({
    collection: ENROLLMENTS_COLLECTION,
    where: {
      and: [{ student: { equals: studentId } }, { course: { equals: courseId } }],
    },
    sort: '-grantedAt',
    limit: 1,
    overrideAccess: true,
  })
  return (result.docs[0] as Enrollment) ?? null
}