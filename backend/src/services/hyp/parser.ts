import { HypError } from '@/services/hyp/errors'

export type ParsedHypQuery = {
  raw: string
  params: Record<string, string>
}

export function parseHypQueryResponse(text: string): ParsedHypQuery {
  const trimmed = String(text || '').trim()
  const params: Record<string, string> = {}
  if (!trimmed) {
    return { raw: trimmed, params }
  }

  // Hyp sign/verify responses are URL-encoded key=value pairs (not JSON).
  if (trimmed.startsWith('<') || /<!DOCTYPE/i.test(trimmed)) {
    throw new HypError('Hyp Pay returned an HTML error page', 'HYP_INVALID_RESPONSE')
  }

  for (const segment of trimmed.replace(/^\?/, '').split('&')) {
    if (!segment) continue
    const eq = segment.indexOf('=')
    const key = eq === -1 ? segment : segment.slice(0, eq)
    const value = eq === -1 ? '' : segment.slice(eq + 1)
    params[decodeURIComponent(key.replace(/\+/g, ' '))] = decodeURIComponent(
      value.replace(/\+/g, ' '),
    )
  }

  return { raw: trimmed, params }
}

export function parseHypStatusCode(text: string): string | null {
  const match = /(?:^|&)CCode=([^&]*)/.exec(String(text || ''))
  if (!match) return null
  return decodeURIComponent(match[1])
}

export function isHypSuccessCode(ccode: string | null | undefined): boolean {
  return String(ccode ?? '').trim() === '0'
}

export function signResponseLooksValid(text: string): boolean {
  const body = String(text || '')
  return body.includes('signature=') && body.includes('action=pay')
}