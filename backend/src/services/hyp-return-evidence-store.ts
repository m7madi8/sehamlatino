import { randomBytes } from 'node:crypto'
import type { PoolClient } from 'pg'

import {
  decryptHypReturnQuery,
  encryptHypReturnQuery,
  sha256HypReturnQuery,
} from '@/lib/hyp-return-evidence-cipher'
import { withPgTransaction } from '@/lib/pg-pool'
import { logHypPaymentEvent } from '@/services/hyp/logging'

export type HypReturnEvidenceState =
  | 'pending'
  | 'retrying'
  | 'verified'
  | 'needs_review'
  | 'rejected'
  | 'resolved'

export type HypReturnEvidenceRow = {
  id: number
  order_reference: string
  order_id: number | null
  payment_id: number | null
  claimed_hyp_transaction_id: string | null
  query_hash: string
  query_ciphertext: string
  state: HypReturnEvidenceState
  last_result_code: string | null
  attempt_count: number
  next_attempt_at: Date | null
  lease_token: string | null
  lease_expires_at: Date | null
  resolved_at: Date | null
  created_at: Date
  updated_at: Date
}

export const HYP_RETURN_QUERY_MAX_BYTES = 4096
export const HYP_RETURN_EVIDENCE_MAX_PER_ORDER = 20
const LEASE_MS = 120_000

export function isEvidenceBlockingCheckout(state: HypReturnEvidenceState): boolean {
  return (
    state === 'pending' ||
    state === 'retrying' ||
    state === 'verified' ||
    state === 'needs_review'
  )
}

/** States that must not block a new hosted payment (forgery / staff-resolved). */
export function evidenceAllowsNewCheckout(state: HypReturnEvidenceState): boolean {
  return state === 'rejected' || state === 'resolved'
}

const BACKOFF_MS = [
  60_000,
  5 * 60_000,
  15 * 60_000,
  60 * 60_000,
  6 * 60 * 60_000,
  24 * 60 * 60_000,
] as const

export function scheduleNextAttemptMs(attemptCount: number): number | null {
  if (attemptCount >= BACKOFF_MS.length) return null
  return BACKOFF_MS[attemptCount] ?? null
}

export type SaveEvidenceInput = {
  orderReference: string
  orderId?: number | null
  paymentId?: number | null
  claimedHypTransactionId?: string | null
  rawQuery: string
}

export type SaveEvidenceResult =
  | { ok: true; row: HypReturnEvidenceRow; created: boolean; rawQuery: string }
  | { ok: false; code: 'QUERY_TOO_LARGE' | 'ORDER_EVIDENCE_CAP' | 'ENCRYPT_FAILED' }

export async function saveOrReuseHypReturnEvidence(
  input: SaveEvidenceInput,
): Promise<SaveEvidenceResult> {
  const raw = String(input.rawQuery || '')
  const bytes = Buffer.byteLength(raw, 'utf8')
  if (bytes === 0 || bytes > HYP_RETURN_QUERY_MAX_BYTES) {
    return { ok: false, code: 'QUERY_TOO_LARGE' }
  }

  const queryHash = sha256HypReturnQuery(raw)
  let ciphertext: string
  try {
    ciphertext = encryptHypReturnQuery(raw)
  } catch {
    return { ok: false, code: 'ENCRYPT_FAILED' }
  }

  return withPgTransaction(async (client) => {
    const existing = await client.query<HypReturnEvidenceRow>(
      `SELECT * FROM hyp_return_evidence
       WHERE order_reference = $1 AND query_hash = $2
       LIMIT 1
       FOR UPDATE`,
      [input.orderReference, queryHash],
    )
    if (existing.rows[0]) {
      return {
        ok: true,
        row: existing.rows[0],
        created: false,
        rawQuery: raw,
      }
    }

    const count = await client.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM hyp_return_evidence WHERE order_reference = $1`,
      [input.orderReference],
    )
    if (Number(count.rows[0]?.n ?? 0) >= HYP_RETURN_EVIDENCE_MAX_PER_ORDER) {
      return { ok: false, code: 'ORDER_EVIDENCE_CAP' }
    }

    const inserted = await client.query<HypReturnEvidenceRow>(
      `INSERT INTO hyp_return_evidence (
         order_reference, order_id, payment_id, claimed_hyp_transaction_id,
         query_hash, query_ciphertext, state
       ) VALUES ($1, $2, $3, $4, $5, $6, 'pending')
       RETURNING *`,
      [
        input.orderReference,
        input.orderId ?? null,
        input.paymentId ?? null,
        input.claimedHypTransactionId?.trim() || null,
        queryHash,
        ciphertext,
      ],
    )
    logHypPaymentEvent('hyp_evidence_saved', {
      orderReference: input.orderReference,
      evidenceId: inserted.rows[0]?.id,
      queryHashPrefix: queryHash.slice(0, 8),
    })
    return { ok: true, row: inserted.rows[0]!, created: true, rawQuery: raw }
  })
}

export function decryptEvidenceQuery(row: HypReturnEvidenceRow): string | null {
  return decryptHypReturnQuery(row.query_ciphertext)
}

export async function releaseHypReturnEvidenceLease(evidenceId: number): Promise<void> {
  await withPgTransaction(async (client) => {
    await client.query(
      `UPDATE hyp_return_evidence
       SET lease_token = NULL, lease_expires_at = NULL, updated_at = now()
       WHERE id = $1`,
      [evidenceId],
    )
  })
}

export async function loadHypReturnEvidenceById(
  evidenceId: number,
): Promise<HypReturnEvidenceRow | null> {
  const res = await withPgTransaction(async (client) =>
    client.query<HypReturnEvidenceRow>(`SELECT * FROM hyp_return_evidence WHERE id = $1`, [evidenceId]),
  )
  return res.rows[0] ?? null
}

export async function updateEvidenceAfterVerifyAttempt(
  evidenceId: number,
  input: {
    state: HypReturnEvidenceState
    lastResultCode: string | null
    incrementAttempt: boolean
    nextAttemptAt?: Date | null
    clearLease?: boolean
  },
): Promise<void> {
  await withPgTransaction(async (client) => {
    await client.query(
      `UPDATE hyp_return_evidence
       SET state = $2::enum_hyp_return_evidence_state,
           last_result_code = $3,
           attempt_count = attempt_count + $4,
           next_attempt_at = $5,
           lease_token = CASE WHEN $6 THEN NULL ELSE lease_token END,
           lease_expires_at = CASE WHEN $6 THEN NULL ELSE lease_expires_at END,
           resolved_at = CASE
             WHEN $2::text IN ('resolved', 'rejected') THEN COALESCE(resolved_at, now())
             ELSE resolved_at
           END,
           updated_at = now()
       WHERE id = $1`,
      [
        evidenceId,
        input.state,
        input.lastResultCode,
        input.incrementAttempt ? 1 : 0,
        input.nextAttemptAt ?? null,
        Boolean(input.clearLease),
      ],
    )
  })
}

export async function orderHasBlockingHypEvidence(orderReference: string): Promise<boolean> {
  const res = await withPgTransaction(async (client) => {
    return client.query<{ state: HypReturnEvidenceState }>(
      `SELECT state FROM hyp_return_evidence
       WHERE order_reference = $1
         AND state IN ('pending', 'retrying', 'verified', 'needs_review')
       LIMIT 1`,
      [orderReference],
    )
  })
  const state = res.rows[0]?.state
  if (!state) return false
  return !evidenceAllowsNewCheckout(state)
}

export async function claimEvidenceForWorker(
  client: PoolClient,
  limit: number,
): Promise<HypReturnEvidenceRow[]> {
  const leaseToken = randomBytes(16).toString('hex')
  const leaseUntil = new Date(Date.now() + LEASE_MS)
  const res = await client.query<HypReturnEvidenceRow>(
    `UPDATE hyp_return_evidence AS e
     SET lease_token = $1,
         lease_expires_at = $2,
         state = CASE WHEN e.state = 'pending' THEN 'retrying'::enum_hyp_return_evidence_state ELSE e.state END,
         updated_at = now()
     WHERE e.id IN (
       SELECT id FROM hyp_return_evidence
       WHERE state IN ('pending', 'retrying')
         AND (next_attempt_at IS NULL OR next_attempt_at <= now())
         AND (lease_expires_at IS NULL OR lease_expires_at < now())
       ORDER BY next_attempt_at NULLS FIRST, created_at
       LIMIT $3
       FOR UPDATE SKIP LOCKED
     )
     RETURNING e.*`,
    [leaseToken, leaseUntil.toISOString(), limit],
  )
  return res.rows
}

export async function purgeResolvedHypReturnEvidenceOlderThan(days: number): Promise<number> {
  const res = await withPgTransaction(async (client) =>
    client.query(
      `DELETE FROM hyp_return_evidence
       WHERE state IN ('resolved', 'rejected')
         AND resolved_at IS NOT NULL
         AND resolved_at < now() - ($1::text || ' days')::interval`,
      [String(days)],
    ),
  )
  return res.rowCount ?? 0
}

export function maskHypTxnForStaff(id: string | null | undefined): string | null {
  if (!id) return null
  const s = String(id).trim()
  if (s.length <= 4) return '****'
  return `${s.slice(0, 3)}***${s.slice(-3)}`
}