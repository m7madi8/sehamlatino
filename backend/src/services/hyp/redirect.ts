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

/** Order ref from redirect query only — for logging; never log the full query string. */
export function readRedirectOrderRef(rawQuery: string): {
  orderReference: string | null
  hasHypTransactionId: boolean
} {
  try {
    const { map } = parseRedirectParamsPreservingOrder(rawQuery)
    const orderReference = String(map.Order || map.Fild1 || '').trim()
    const hasHypTransactionId = Boolean(String(map.Id || '').trim())
    return {
      orderReference: orderReference || null,
      hasHypTransactionId,
    }
  } catch {
    return { orderReference: null, hasHypTransactionId: false }
  }
}