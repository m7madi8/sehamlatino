import {
  assertHypPayOperational,
  getHypPayConfig,
  HYP_PAY_API_BASE,
} from '@/services/hyp/config'
import { assertHypPaymentDeploymentAllowed } from '@/services/hyp/deployment-guard'
import { HypError } from '@/services/hyp/errors'
import { logHypPaymentEvent, safeHypLogUrl } from '@/services/hyp/logging'
import { signResponseLooksValid } from '@/services/hyp/parser'
import type { HypFetchResult, HypVerifyResult } from '@/services/hyp/types'
import { classifyHypVerifyOutcome } from '@/services/hyp/verify-outcome'

export type HypFetchFn = (url: string, init?: RequestInit) => Promise<Response>

const defaultFetch: HypFetchFn = (...args) => fetch(...args)

const HYP_VERIFY_TIMEOUT_MS = 8_000

async function hypPayGetWithTimeout(
  queryString: string,
  fetchFn: HypFetchFn = defaultFetch,
): Promise<HypFetchResult> {
  const url = queryString.startsWith('http') ? queryString : `${HYP_PAY_API_BASE}?${queryString}`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), HYP_VERIFY_TIMEOUT_MS)
  let res: Response
  try {
    res = await fetchFn(url, { method: 'GET', cache: 'no-store', signal: controller.signal })
  } catch (err) {
    clearTimeout(timer)
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, status: 0, text: '' }
    }
    throw new HypError('Could not reach the payment gateway', 'HYP_NETWORK')
  }
  clearTimeout(timer)
  const text = (await res.text()).trim()
  return { ok: res.ok, status: res.status, text }
}

/**
 * Server-to-server GET to Hyp Pay (APISign SIGN / VERIFY).
 * Response body is a URL-encoded query string (not JSON).
 */
export async function hypPayGet(
  queryString: string,
  fetchFn: HypFetchFn = defaultFetch,
): Promise<HypFetchResult> {
  const url = queryString.startsWith('http') ? queryString : `${HYP_PAY_API_BASE}?${queryString}`
  let res: Response
  try {
    res = await fetchFn(url, { method: 'GET', cache: 'no-store' })
  } catch {
    throw new HypError('Could not reach the payment gateway', 'HYP_NETWORK')
  }
  const text = (await res.text()).trim()
  return { ok: res.ok, status: res.status, text }
}

export function buildHostedPaymentUrl(signedQueryString: string): string {
  const qs = signedQueryString.replace(/^\?/, '')
  return `${HYP_PAY_API_BASE}?${qs}`
}

/**
 * APISign SIGN — returns signed query string to append to payment page base URL.
 */
export async function requestPaymentPageSign(
  signParams: URLSearchParams,
  fetchFn: HypFetchFn = defaultFetch,
): Promise<string> {
  assertHypPayOperational()
  assertHypPaymentDeploymentAllowed()

  let text = ''
  let ok = false
  try {
    const res = await hypPayGet(signParams.toString(), fetchFn)
    text = res.text
    ok = res.ok
  } catch (err) {
    if (err instanceof HypError) throw err
    throw new HypError('Could not reach the payment gateway', 'HYP_NETWORK')
  }

  if (!ok || !text || !signResponseLooksValid(text)) {
    logHypPaymentEvent('sign_failed', { httpOk: ok, bodyLength: text.length })
    throw new HypError('Hyp Pay could not sign the payment request', 'HYP_SIGN_FAILED')
  }

  return text
}

/**
 * APISign VERIFY — redirectQuery must preserve parameter order from the success redirect.
 * @see https://developers.hyp.co.il/pay/security/transaction-validation
 */
export async function verifyHypRedirect(
  redirectQuery: string,
  fetchFn: HypFetchFn = defaultFetch,
): Promise<HypVerifyResult> {
  assertHypPayOperational()
  assertHypPaymentDeploymentAllowed()

  const trimmed = String(redirectQuery || '').replace(/^\?/, '')
  if (!trimmed) {
    throw new HypError('Missing redirect query for verification', 'HYP_INVALID_REDIRECT_QUERY')
  }

  const cfg = getHypPayConfig()
  const auth = new URLSearchParams({
    action: 'APISign',
    What: 'VERIFY',
    Masof: cfg.masof,
    KEY: cfg.apiKey,
    PassP: cfg.apiPassp,
  })
  const verifyQuery = `${auth.toString()}&${trimmed}`
  const verifyUrl = `${HYP_PAY_API_BASE}?${verifyQuery}`

  let text = ''
  let ok = false
  let status = 0
  try {
    const res = await hypPayGetWithTimeout(verifyQuery, fetchFn)
    text = res.text
    ok = res.ok
    status = res.status
  } catch {
    return {
      verified: false,
      ccode: null,
      raw: '',
      outcome: 'retryable',
      requestUrlForLog: safeHypLogUrl(verifyUrl),
    }
  }

  const classified = classifyHypVerifyOutcome({ ok, status, text })
  return {
    verified: classified.verified,
    ccode: classified.ccode,
    raw: text,
    outcome: classified.outcome,
    requestUrlForLog: safeHypLogUrl(verifyUrl),
  }
}