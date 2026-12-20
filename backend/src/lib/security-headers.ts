import type { AppEnv } from '@/lib/env'

export function buildProductionSecurityHeaders(appEnv: AppEnv): Array<{ key: string; value: string }> {
  const headers: Array<{ key: string; value: string }> = [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
    {
      key: 'Permissions-Policy',
      value: 'camera=(), microphone=(), geolocation=(), payment=(self "https://pay.hyp.co.il")',
    },
  ]

  if (appEnv === 'production' && process.env.ENABLE_HSTS === 'true') {
    headers.push({
      key: 'Strict-Transport-Security',
      value: 'max-age=63072000; includeSubDomains; preload',
    })
  }

  if (process.env.ENABLE_CSP_REPORT_ONLY === 'true') {
    headers.push({
      key: 'Content-Security-Policy-Report-Only',
      value: [
        "default-src 'self'",
        "base-uri 'self'",
        "frame-ancestors 'self'",
        "frame-src 'self' https://pay.hyp.co.il https://player.mediadelivery.net https://accounts.google.com",
        "img-src 'self' data: https: blob:",
        "font-src 'self' data: https:",
        "style-src 'self' 'unsafe-inline' https:",
        "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://player.mediadelivery.net",
        "connect-src 'self' https:",
      ].join('; '),
    })
  }

  return headers
}