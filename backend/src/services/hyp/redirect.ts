import { isPublicOrderReference } from '@/lib/hyp-return-routing'

/**
 * Parse Hyp Pay success redirect query string without reordering (required for VERIFY).
 */

export type RedirectParamPair = {
  key: string
  rawKey: string
  rawValue: string
}

export type ParsedRedirectQuery = {
  map: Record<string, string>
  pairs: RedirectParamPair[]
  raw: string
}

export function extractRedirectQueryFromUrl(requestUrl: string): string {
  const url = String(requestUrl || '')
  const qIndex = url.indexOf('?')
  if (qIndex === -1) return ''
  const hashIndex = url.indexOf('#', qIndex)
  return url.slice(qIndex + 1, hashIndex === -1 ? undefined : hashIndex)
}

export function parseRedirectParamsPreservingOrder(rawQuery: string): ParsedRedirectQuery {
  const map: Record<string, string> = {}
  const pairs: RedirectParamPair[] = []
  const qs = String(rawQuery || '').replace(/^\?/, '')
  if (!qs) return { map, pairs, raw: '' }

  for (const segment of qs.split('&')) {
    if (!segment) continue
    const eq = segment.indexOf('=')
    const key = eq === -1 ? segment : segment.slice(0, eq)
    const value = eq === -1 ? '' : segment.slice(eq + 1)
    const decodedKey = decodeURIComponent(key.replace(/\+/g, ' '))
    const decodedValue = decodeURIComponent(value.replace(/\+/g, ' '))
    map[decodedKey] = decodedValue
    pairs.push({ key: decodedKey, rawKey: key, rawValue: value })
  }

  return { map, pairs, raw: qs }
}

export type ResolveHypOrderRefResult =
  | { ok: true; orderReference: string }
  | { ok: false; code: 'MISSING_ORDER' | 'ORDER_REFERENCE_MISMATCH' }

/**
 * Hyp often echoes `Order` as its internal id while `Fild1` keeps the merchant `SEA-…` ref from SIGN.
 * Reject only when two distinct Seham public refs disagree (tamper); never skip VERIFY on the full query.
 */
export function resolveHypRedirectOrderReference(
  redirectParams: Record<string, string>,
): ResolveHypOrderRefResult {
  const orderParam = String(redirectParams.Order || '').trim()
  const fild1 = String(redirectParams.Fild1 || '').trim()

  if (!orderParam && !fild1) {
    return { ok: false, code: 'MISSING_ORDER' }
  }
  if (orderParam && fild1 && orderParam === fild1) {
    return { ok: true, orderReference: orderParam }
  }

  const orderIsSeham = isPublicOrderReference(orderParam)
  const fild1IsSeham = isPublicOrderReference(fild1)

  if (orderIsSeham && fild1IsSeham) {
    return { ok: false, code: 'ORDER_REFERENCE_MISMATCH' }
  }
  if (fild1IsSeham) {
    return { ok: true, orderReference: fild1 }
  }
  if (orderIsSeham) {
    return { ok: true, orderReference: orderParam }
  }

  if (orderParam && fild1 && orderParam !== fild1) {
    return { ok: false, code: 'ORDER_REFERENCE_MISMATCH' }
  }

  return { ok: true, orderReference: orderParam || fild1 }
}

/** Order ref from redirect query only — for logging; never log the full query string. */
export function readRedirectOrderRef(rawQuery: string): {
  orderReference: string | null
  hasHypTransactionId: boolean
} {
  try {
    const { map } = parseRedirectParamsPreservingOrder(rawQuery)
    const resolved = resolveHypRedirectOrderReference(map)
    const hasHypTransactionId = Boolean(String(map.Id || '').trim())
    return {
      orderReference: resolved.ok ? resolved.orderReference : null,
      hasHypTransactionId,
    }
  } catch {
    return { orderReference: null, hasHypTransactionId: false }
  }
}