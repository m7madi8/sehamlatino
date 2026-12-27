import { isHypSuccessCode, parseHypStatusCode } from '@/services/hyp/parser'
import type { HypVerifyOutcome } from '@/services/hyp/types'

export type ClassifiedVerifyOutcome = {
  outcome: HypVerifyOutcome
  verified: boolean
  ccode: string | null
}

const CONFIG_ERROR_CODES = new Set(['901', '902', '904'])
const RETRYABLE_CODES = new Set(['999'])

/**
 * Classify Hyp APISign VERIFY HTTP result (fail-closed).
 *
 * Official Hyp Pay transaction-validation docs document only CCode=0 as success;
 * other codes are gateway-defined. This mapping follows Seham recovery policy:
 * - Never treat VERIFY non-zero as an automatic card decline (avoid false negatives).
 * - Retry transient/provider errors; staff-review parameter/signature mismatches.
 */
export function classifyHypVerifyOutcome(httpResult: {
  ok: boolean
  status?: number
  text: string
}): ClassifiedVerifyOutcome {
  const text = String(httpResult?.text ?? '').trim()
  const ok = Boolean(httpResult?.ok)
  const httpStatus = httpResult?.status ?? 0

  if (!text) {
    return { outcome: 'retryable', verified: false, ccode: null }
  }
  if (!ok) {
    const ccode = parseHypStatusCode(text)
    return { outcome: 'retryable', verified: false, ccode }
  }

  const ccodeRaw = parseHypStatusCode(text)
  if (ccodeRaw == null || String(ccodeRaw).trim() === '') {
    return { outcome: 'retryable', verified: false, ccode: null }
  }

  const ccode = String(ccodeRaw).trim()

  if (isHypSuccessCode(ccode)) {
    return { outcome: 'paid', verified: true, ccode }
  }

  if (CONFIG_ERROR_CODES.has(ccode)) {
    return { outcome: 'configuration_error', verified: false, ccode }
  }

  if (RETRYABLE_CODES.has(ccode)) {
    return { outcome: 'retryable', verified: false, ccode }
  }

  /** Hyp VERIFY CCode=200: missing/invalid VERIFY parameters (documented in kit + production logs). */
  if (ccode === '200' || ccode === '250') {
    return { outcome: 'needs_review', verified: false, ccode }
  }

  if (/^\d+$/.test(ccode)) {
    return { outcome: 'needs_review', verified: false, ccode }
  }

  if (!Number.isFinite(httpStatus) || httpStatus < 200 || httpStatus >= 300) {
    return { outcome: 'retryable', verified: false, ccode }
  }

  return { outcome: 'retryable', verified: false, ccode }
}