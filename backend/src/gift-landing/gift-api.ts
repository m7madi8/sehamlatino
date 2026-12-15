import type { GiftLandingDto } from '@/services/gift-landing'

import type { GiftLocale } from './copy'

export type GiftReadyDto = Extract<GiftLandingDto, { state: 'ready' }>

export class GiftApiError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
  ) {
    super(message)
  }
}

type ErrorBody = { error?: string; code?: string }

function endpoint(token: string, action: string, locale: GiftLocale): string {
  return `/api/academy/v1/gifts/claim/${encodeURIComponent(token)}${action}?lang=${locale}`
}

async function request<T>(url: string, method: 'GET' | 'POST', signal?: AbortSignal): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      headers: { Accept: 'application/json' },
      signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new GiftApiError('network', 'network', 0)
  }
  const body = (await res.json().catch(() => null)) as (T & ErrorBody) | null
  if (!res.ok || !body) {
    throw new GiftApiError(body?.error ?? 'error', body?.code ?? 'unknown', res.status)
  }
  return body
}

export async function fetchGift(
  token: string,
  locale: GiftLocale,
  signal?: AbortSignal,
): Promise<GiftLandingDto> {
  const { gift } = await request<{ gift: GiftLandingDto }>(endpoint(token, '', locale), 'GET', signal)
  return gift
}

export async function openGift(token: string, locale: GiftLocale): Promise<void> {
  await request<{ opened: true }>(endpoint(token, '/open', locale), 'POST')
}

export async function revealGiftCode(
  token: string,
  locale: GiftLocale,
): Promise<{ code: string; expiresAt: string | null }> {
  const { coupon } = await request<{ coupon: { code: string; expiresAt: string | null } }>(
    endpoint(token, '/reveal', locale),
    'POST',
  )
  return coupon
}

/** Binds this browser to the gift (HttpOnly cookie) and returns where to continue. */
export async function continueToRedeem(token: string, locale: GiftLocale): Promise<string> {
  const { continuePath } = await request<{ continuePath: string; redeemSession: true }>(
    endpoint(token, '/continue', locale),
    'POST',
  )
  return continuePath
}
