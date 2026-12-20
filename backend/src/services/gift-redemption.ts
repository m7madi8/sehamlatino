import type { PoolClient } from 'pg'
import type { Payload } from 'payload'

import { GIFT_VOUCHERS_COLLECTION } from '@/lib/constants'
import { giftCodeMatches, hashGiftCode, normalizeGiftCodeInput } from '@/lib/gift-code'
import { withPgTransaction } from '@/lib/pg-pool'
import type { GiftVoucher, Student } from '@/payload-types'
import { computeExpiresAtUTC } from '@/lib/access-policy-snapshot'
import type { AccessDurationPolicy } from '@/lib/catalog-access-duration'
import { resolveCourseAccessPolicyForGrant } from '@/lib/bachata-course-access'
import { recordSecurityAudit } from '@/services/audit-log'
import {
  isEnrollmentUniqueViolation,
  prepareEnrollmentGrantSlot,
} from '@/services/enrollment-integrity'
import { getStudentCourseEntitlement } from '@/services/entitlement'

export class GiftRedemptionError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status = 400,
  ) {
    super(message)
  }
}

export type RedeemResult = {
  voucherId: number
  status: string
  fulfillmentMode: string
  courseSlug: string | null
  enrollmentId: number | null
  message: string
}

export type RedeemOptions = {
  /** Vitest-only: throw after voucher claim to verify rollback. */
  testFailAfterClaim?: boolean
}

type LockedVoucherRow = {
  id: number
  status: string
  expires_at: Date | null
  fulfillment_mode: string
  gift_product_id: number
  related_course_id: number | null
  course_slug: string | null
  access_duration_kind: string | null
  access_duration_value: number | null
}

async function findVoucherByHashForUpdate(
  client: PoolClient,
  codeHash: string,
): Promise<LockedVoucherRow | null> {
  const res = await client.query<LockedVoucherRow>(
    `SELECT gv.id,
            gv.status,
            gv.expires_at,
            gv.fulfillment_mode,
            gv.gift_product_id,
            gp.related_course_id,
            c.slug AS course_slug,
            c.access_duration_kind,
            c.access_duration_value
     FROM gift_vouchers gv
     INNER JOIN gift_products gp ON gp.id = gv.gift_product_id
     LEFT JOIN courses c ON c.id = gp.related_course_id
     WHERE gv.code_hash = $1
     FOR UPDATE OF gv`,
    [codeHash],
  )
  return res.rows[0] ?? null
}

function assertRedeemableVoucher(
  row: LockedVoucherRow,
  now: Date,
): { terminalError?: GiftRedemptionError; expire?: boolean } {
  if (row.status === 'redeemed' || row.status === 'fulfilled') {
    return {
      terminalError: new GiftRedemptionError(
        'This gift has already been used.',
        'already_redeemed',
        409,
      ),
    }
  }
  if (row.status === 'revoked' || row.status === 'cancelled') {
    return {
      terminalError: new GiftRedemptionError(
        'This gift is no longer available.',
        'revoked',
        403,
      ),
    }
  }
  if (row.status === 'pending_payment' || row.status === 'expired') {
    return {
      terminalError: new GiftRedemptionError(
        'This gift is not available for redemption.',
        'unavailable',
        403,
      ),
    }
  }
  if (row.status !== 'issued') {
    return {
      terminalError: new GiftRedemptionError(
        'This gift is not available for redemption.',
        'unavailable',
        403,
      ),
    }
  }
  if (row.expires_at && row.expires_at.getTime() < now.getTime()) {
    return { expire: true }
  }
  return {}
}

export async function redeemGiftVoucher(
  payload: Payload,
  student: Student,
  code: string,
  now = new Date(),
  options?: RedeemOptions,
): Promise<RedeemResult> {
  const normalized = normalizeGiftCodeInput(code)
  if (normalized.length < 8) {
    throw new GiftRedemptionError('Invalid gift code.', 'invalid_code', 400)
  }

  const codeHash = hashGiftCode(normalized)

  const txResult = await withPgTransaction(async (client) => {
    const locked = await findVoucherByHashForUpdate(client, codeHash)
    if (!locked) {
      throw new GiftRedemptionError('Gift code is not valid.', 'invalid_code', 400)
    }

    const gate = assertRedeemableVoucher(locked, now)
    if (gate.terminalError) throw gate.terminalError
    if (gate.expire) {
      await client.query(
        `UPDATE gift_vouchers SET status = 'expired', updated_at = now() WHERE id = $1`,
        [locked.id],
      )
      throw new GiftRedemptionError('This gift has expired.', 'expired', 403)
    }

    const isDigital = locked.fulfillment_mode === 'digital_course'
  const courseId = locked.related_course_id
    if (isDigital && courseId == null) {
      throw new GiftRedemptionError('Course gift is misconfigured.', 'misconfigured', 503)
    }

    if (isDigital && courseId != null) {
      const existing = await getStudentCourseEntitlement(payload, student.id, courseId, now)
      if (existing?.canLearn) {
        throw new GiftRedemptionError(
          'You already have access to this course.',
          'already_enrolled',
          409,
        )
      }
    }

    const nextStatus = isDigital ? 'redeemed' : 'awaiting_scheduling'
    const claim = await client.query<{ id: number }>(
      `UPDATE gift_vouchers
       SET status = $2::enum_gift_vouchers_status,
           redeemed_at = $3::timestamptz,
           redeemed_by_id = $4,
           fulfilled_at = CASE WHEN $5::boolean THEN $3::timestamptz ELSE NULL END,
           coordination_status = CASE
             WHEN $5::boolean THEN coordination_status
             ELSE 'pending'::enum_gift_vouchers_coordination_status
           END,
           updated_at = now()
       WHERE id = $1 AND status = 'issued'::enum_gift_vouchers_status
       RETURNING id`,
      [locked.id, nextStatus, now.toISOString(), student.id, isDigital],
    )

    if (!claim.rowCount) {
      throw new GiftRedemptionError(
        'This gift has already been used.',
        'already_redeemed',
        409,
      )
    }

    if (options?.testFailAfterClaim && process.env.APP_ENV === 'test') {
      throw new Error('TEST_FAIL_AFTER_CLAIM')
    }

    let enrollmentId: number | null = null
    if (isDigital && courseId != null) {
      const sourceRef = `gift-voucher-${locked.id}`
      const slot = await prepareEnrollmentGrantSlot(client, student.id, courseId, now)
      if (slot.blockingId != null) {
        throw new GiftRedemptionError(
          'You already have access to this course.',
          'already_enrolled',
          409,
        )
      }

      const catalogPolicy = {
        kind: (locked.access_duration_kind as AccessDurationPolicy['kind']) || 'calendar_months',
        value: locked.access_duration_value ?? 12,
      } satisfies AccessDurationPolicy
      const policy = resolveCourseAccessPolicyForGrant(locked.course_slug, catalogPolicy)
      const policyKind = policy.kind
      const policyValue = policy.value ?? catalogPolicy.value
      const startsAt = now
      const expiresAt = computeExpiresAtUTC(startsAt, policy)

      let insert
      try {
        insert = await client.query<{ id: number }>(
          `INSERT INTO enrollments (
            student_id,
            course_id,
            status,
            source,
            source_reference,
            starts_at,
            expires_at,
            granted_at,
            access_policy_snapshot_kind,
            access_policy_snapshot_value,
            access_policy_snapshot_course_id,
            access_policy_snapshot_course_slug,
            access_policy_snapshot_snapshotted_at,
            updated_at,
            created_at
          ) VALUES (
            $1, $2, 'active', 'gift', $3, $4, $5, $4,
            $6::enum_enrollments_access_policy_snapshot_kind,
            $7, $8, $9, $4, now(), now()
          )
          ON CONFLICT (source_reference) DO NOTHING
          RETURNING id`,
          [
            student.id,
            courseId,
            sourceRef,
            startsAt.toISOString(),
            expiresAt?.toISOString() ?? null,
            policyKind,
            policyValue,
            courseId,
            locked.course_slug,
          ],
        )
      } catch (err) {
        if (isEnrollmentUniqueViolation(err)) {
          throw new GiftRedemptionError(
            'You already have access to this course.',
            'already_enrolled',
            409,
          )
        }
        throw err
      }

      if (insert.rowCount === 0) {
        const existingEnroll = await client.query<{ id: number }>(
          `SELECT id FROM enrollments WHERE source_reference = $1`,
          [sourceRef],
        )
        enrollmentId = existingEnroll.rows[0]?.id ?? null
        if (!enrollmentId) {
          throw new GiftRedemptionError(
            'This gift has already been used.',
            'already_redeemed',
            409,
          )
        }
      } else {
        enrollmentId = insert.rows[0]!.id
      }

      await client.query(
        `UPDATE gift_vouchers SET fulfillment_enrollment_id = $2, updated_at = now() WHERE id = $1`,
        [locked.id, enrollmentId],
      )
    }

    return {
      voucherId: locked.id,
      status: nextStatus,
      fulfillmentMode: locked.fulfillment_mode,
      courseSlug: locked.course_slug,
      enrollmentId,
      previousStatus: 'issued' as const,
    }
  })

  await recordSecurityAudit(payload, 'gift_voucher_redeemed', {
    actorType: 'student',
    actorId: student.id,
    subjectType: 'gift_voucher',
    subjectId: txResult.voucherId,
    metadata: {
      previousStatus: txResult.previousStatus,
      newStatus: txResult.status,
      enrollmentId: txResult.enrollmentId,
      fulfillmentMode: txResult.fulfillmentMode,
    },
  })

  const message =
    txResult.fulfillmentMode === 'digital_course'
      ? 'Course access has been added to your library.'
      : 'Gift received. Seham will coordinate scheduling with you.'

  return {
    voucherId: txResult.voucherId,
    status: txResult.status,
    fulfillmentMode: txResult.fulfillmentMode,
    courseSlug: txResult.courseSlug,
    enrollmentId: txResult.enrollmentId,
    message,
  }
}

/** Legacy hash scan — staff/tests only; redemption uses hash index + row lock. */
async function findVoucherByCodeHashCandidates(
  payload: Payload,
  plain: string,
): Promise<GiftVoucher | null> {
  const normalized = normalizeGiftCodeInput(plain)
  const hash = hashGiftCode(normalized)
  const match = await payload.find({
    collection: GIFT_VOUCHERS_COLLECTION,
    where: { codeHash: { equals: hash } },
    limit: 1,
    depth: 1,
    overrideAccess: true,
  })
  const row = match.docs[0] as GiftVoucher | undefined
  if (row && giftCodeMatches(normalized, row.codeHash)) return row
  return null
}

export { findVoucherByCodeHashCandidates as _findVoucherByCodeHashCandidatesForTests }

export async function issueTestGiftVoucher(
  payload: Payload,
  params: {
    giftProductId: number
    recipientEmail: string
    recipientName?: string
    giftMessage?: string
    expiresAt?: string
  },
): Promise<{ voucherId: number; redemptionCode: string }> {
  const { generateGiftRedemptionCode } = await import('@/lib/gift-code')
  const { plain, hash, suffix } = generateGiftRedemptionCode()
  const product = await payload.findByID({
    collection: 'gift-products',
    id: params.giftProductId,
    depth: 0,
    overrideAccess: true,
  })

  const row = await payload.create({
    collection: GIFT_VOUCHERS_COLLECTION,
    data: {
      giftProduct: params.giftProductId,
      recipientEmail: params.recipientEmail.toLowerCase(),
      recipientName: params.recipientName,
      giftMessage: params.giftMessage?.slice(0, 500),
      codeHash: hash,
      codeSuffix: suffix,
      status: 'issued',
      issuedAt: new Date().toISOString(),
      expiresAt: params.expiresAt,
      fulfillmentMode: product.fulfillmentMode,
      coordinationStatus: 'pending',
    },
    overrideAccess: true,
  })

  await recordSecurityAudit(payload, 'gift_voucher_issued', {
    actorType: 'system',
    subjectType: 'gift_voucher',
    subjectId: row.id,
    metadata: { giftProductId: params.giftProductId, testFixture: true },
  })

  return { voucherId: row.id, redemptionCode: plain }
}