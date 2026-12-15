import type { PoolClient } from 'pg'
import type { Payload } from 'payload'

import { ENROLLMENTS_COLLECTION } from '@/lib/constants'
import { withPgTransaction } from '@/lib/pg-pool'

/** Persist time-based expiry so partial unique indexes stay correct without volatile predicates. */
export async function expireStaleEnrollmentsForPair(
  client: PoolClient,
  studentId: number,
  courseId: number,
  now = new Date(),
): Promise<number> {
  const result = await client.query(
    `UPDATE enrollments
     SET status = 'expired'::enum_enrollments_status,
         updated_at = now()
     WHERE student_id = $1
       AND course_id = $2
       AND status IN ('scheduled'::enum_enrollments_status, 'active'::enum_enrollments_status)
       AND expires_at IS NOT NULL
       AND expires_at <= $3::timestamptz`,
    [studentId, courseId, now.toISOString()],
  )
  return result.rowCount ?? 0
}

export async function lockEnrollmentPair(
  client: PoolClient,
  studentId: number,
  courseId: number,
): Promise<void> {
  // Transaction-scoped advisory lock — serializes grants for the same student+course.
  await client.query('SELECT pg_advisory_xact_lock($1, $2)', [studentId, courseId])
}

export async function prepareEnrollmentGrantSlot(
  client: PoolClient,
  studentId: number,
  courseId: number,
  now = new Date(),
): Promise<{ blockingId: number | null }> {
  await lockEnrollmentPair(client, studentId, courseId)
  await expireStaleEnrollmentsForPair(client, studentId, courseId, now)

  const live = await client.query<{ id: number }>(
    `SELECT id
     FROM enrollments
     WHERE student_id = $1
       AND course_id = $2
       AND status IN ('scheduled'::enum_enrollments_status, 'active'::enum_enrollments_status)
     ORDER BY id ASC
     LIMIT 1
     FOR UPDATE`,
    [studentId, courseId],
  )

  return { blockingId: live.rows[0]?.id ?? null }
}

/**
 * Best-effort expire + conflict detection for Payload Local API create hooks.
 * The partial unique index remains the concurrency backstop.
 */
export async function assertEnrollmentSlotAvailable(
  _payload: Payload,
  studentId: number,
  courseId: number,
  now = new Date(),
): Promise<void> {
  await withPgTransaction(async (client) => {
    const { blockingId } = await prepareEnrollmentGrantSlot(client, studentId, courseId, now)
    if (blockingId != null) {
      throw new Error('Student already has a scheduled or active enrollment for this course.')
    }
  })
}

export function isEnrollmentUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const code = 'code' in err ? String((err as { code?: unknown }).code ?? '') : ''
  const constraint =
    'constraint' in err ? String((err as { constraint?: unknown }).constraint ?? '') : ''
  const message = err instanceof Error ? err.message : String(err)
  return (
    code === '23505' ||
    constraint.includes('enrollments_live_student_course') ||
    /enrollments_live_student_course/i.test(message) ||
    /duplicate key value.*enrollments/i.test(message)
  )
}

void ENROLLMENTS_COLLECTION
