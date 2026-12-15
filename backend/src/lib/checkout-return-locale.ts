export const CHECKOUT_RETURN_LOCALE_COOKIE = 'seham_checkout_return_locale'

export type CheckoutReturnLocale = 'ar' | 'en'

export function parseCheckoutReturnLocale(value: unknown): CheckoutReturnLocale {
  return String(value || '').trim().toLowerCase() === 'en' ? 'en' : 'ar'
}

export function checkoutPagePath(locale: CheckoutReturnLocale): string {
  return locale === 'en' ? '/en/checkout.html' : '/checkout.html'
}

function cookieSecure(env: { NODE_ENV?: string; APP_ENV?: string }): boolean {
  return env.NODE_ENV === 'production' || env.APP_ENV === 'production'
}

export function formatCheckoutReturnLocaleCookie(
  locale: CheckoutReturnLocale,
  env: { NODE_ENV?: string; APP_ENV?: string },
): string {
  const parts = [
    `${CHECKOUT_RETURN_LOCALE_COOKIE}=${locale}`,
    'Path=/',
    'Max-Age=7200',
    'SameSite=Lax',
    'HttpOnly',
  ]
  if (cookieSecure(env)) parts.push('Secure')
  return parts.join('; ')
}

/** Read locale cookie set at checkout session creation (not from open redirect). */
export function readCheckoutReturnLocaleFromCookie(cookieHeader: string | null | undefined): CheckoutReturnLocale {
  const header = String(cookieHeader || '')
  if (!header) return 'ar'
  const parts = header.split(';')
  for (const part of parts) {
    const [rawKey, rawVal] = part.trim().split('=')
    if (rawKey === CHECKOUT_RETURN_LOCALE_COOKIE) {
      return parseCheckoutReturnLocale(decodeURIComponent(rawVal || ''))
    }
  }
  return 'ar'
}