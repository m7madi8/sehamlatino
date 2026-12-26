import { isHypSuccessCode, parseHypStatusCode } from '@/services/hyp/parser'
import type { HypVerifyOutcome } from '@/services/hyp/types'

export type ClassifiedVerifyOutcome = {
  outcome: HypVerifyOutcome
  verified: boolean
  ccode: string | null
}

/**
 * Classify Hyp APISign VERIFY HTTP result (fail-closed).
 * Authoritative success is CCode=0 per Hyp Pay transaction validation docs.
 */
export function classifyHypVerifyOutcome(httpResult: {
  ok: boolean
  status?: number
  text: string
}): ClassifiedVerifyOutcome {
  const text = String(httpResult?.text ?? '').trim()
  const ok = Boolean(httpResult?.ok)

  if (!text) {
    return { outcome: 'unavailable', verified: false, ccode: null }
  }
  if (!ok) {
    const ccode = parseHypStatusCode(text)
    return { outcome: 'unavailable', verified: false, ccode }
  }

  const ccodeRaw = parseHypStatusCode(text)
  if (ccodeRaw == null || String(ccodeRaw).trim() === '') {
    return { outcome: 'unavailable', verified: false, ccode: null }
  }

  const ccode = String(ccodeRaw).trim()

  if (isHypSuccessCode(ccode)) {
    return { outcome: 'paid', verified: true, ccode }
  }

  /** Hyp Pay: missing/invalid VERIFY request parameters — not a card decline. */
  if (ccode === '200') {
    return { outcome: 'unavailable', verified: false, ccode }
  }

  if (/^\d+$/.test(ccode)) {
    return { outcome: 'declined', verified: false, ccode }
  }

  return { outcome: 'unavailable', verified: false, ccode }
}