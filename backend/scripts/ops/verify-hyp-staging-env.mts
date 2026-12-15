/**
 * Lists missing Hyp/staging commerce env keys (never prints secret values).
 * Usage: npx tsx scripts/ops/verify-hyp-staging-env.mts
 */
import { config as loadEnv } from 'dotenv'
import path from 'node:path'

loadEnv({ path: path.resolve(import.meta.dirname, '../../.env') })

const REQUIRED_WHEN_HYP = [
  'PAYMENT_PROVIDER',
  'HYP_PAYMENTS_ENABLED',
  'HYP_TERMINAL_ID',
  'HYP_API_KEY',
  'HYP_API_PASSP',
  'HYP_RETURN_URL',
  'FRONTEND_URL',
  'SERVER_URL',
] as const

const RECOMMENDED = ['TRUSTED_ORIGINS', 'APP_ENV'] as const

function present(key: string): boolean {
  const v = process.env[key]
  return typeof v === 'string' && v.trim().length > 0
}

function main() {
  const provider = (process.env.PAYMENT_PROVIDER || '').trim().toLowerCase()
  const hypEnabled = process.env.HYP_PAYMENTS_ENABLED === 'true'
  const missing: string[] = []
  const warnings: string[] = []

  if (provider !== 'hyp') {
    warnings.push('PAYMENT_PROVIDER is not "hyp" — hosted checkout will not activate.')
  }
  if (!hypEnabled) {
    warnings.push('HYP_PAYMENTS_ENABLED is not "true".')
  }

  for (const key of ['FRONTEND_URL', 'SERVER_URL']) {
    if (!present(key)) missing.push(key)
  }

  if (provider === 'hyp' || hypEnabled) {
    for (const key of REQUIRED_WHEN_HYP) {
      if (!present(key)) missing.push(key)
    }
  }

  for (const key of RECOMMENDED) {
    if (!present(key)) warnings.push(`Optional/recommended unset: ${key}`)
  }

  if (present('HYP_RETURN_URL') && present('SERVER_URL')) {
    const ret = process.env.HYP_RETURN_URL!.trim()
    const expectedSuffix = '/api/academy/v1/payment/hyp/return'
    if (!ret.endsWith(expectedSuffix)) {
      warnings.push(`HYP_RETURN_URL should end with ${expectedSuffix}`)
    }
  }

  if (present('FRONTEND_URL') && present('TRUSTED_ORIGINS')) {
    const front = process.env.FRONTEND_URL!.replace(/\/$/, '')
    const trusted = process.env.TRUSTED_ORIGINS!.split(',').map((s) => s.trim().replace(/\/$/, ''))
    if (!trusted.includes(front)) {
      warnings.push('FRONTEND_URL is not listed in TRUSTED_ORIGINS (checkout POST may 403).')
    }
  }

  function hostOf(url: string): string | null {
    try {
      return new URL(url).host
    } catch {
      return null
    }
  }

  if (present('HYP_RETURN_URL') && present('SERVER_URL')) {
    const retHost = hostOf(process.env.HYP_RETURN_URL!.trim())
    const srvHost = hostOf(process.env.SERVER_URL!.trim())
    if (retHost && srvHost && retHost !== srvHost) {
      warnings.push(
        `HYP_RETURN_URL host (${retHost}) differs from SERVER_URL host (${srvHost}) — return must hit the public API.`,
      )
    }
  }

  if (present('HYP_TERMINAL_ID')) {
    const masof = process.env.HYP_TERMINAL_ID!.trim()
    if (!masof.startsWith('00100')) {
      warnings.push(
        'HYP_TERMINAL_ID does not start with 00100 — Hyp docs use 00100* for test terminals; confirm before staging smoke.',
      )
    } else {
      console.log('HYP_TERMINAL: appears to be Hyp test Masof prefix (00100*)')
    }
  }

  if (present('HYP_ENVIRONMENT')) {
    const hypEnv = process.env.HYP_ENVIRONMENT!.trim().toLowerCase()
    if (hypEnv !== 'test' && (process.env.APP_ENV === 'staging' || process.env.APP_ENV === 'development')) {
      warnings.push('HYP_ENVIRONMENT is not "test" while APP_ENV is non-production — double-check before smoke.')
    }
  } else if (hypEnabled) {
    warnings.push('HYP_ENVIRONMENT unset (code default is production) — set HYP_ENVIRONMENT=test for staging smoke.')
  }

  if (present('SERVER_URL') && present('FRONTEND_URL')) {
    const s = process.env.SERVER_URL!.replace(/\/$/, '')
    const f = process.env.FRONTEND_URL!.replace(/\/$/, '')
    if (s !== f) {
      console.log(
        'TOPOLOGY: split API/site hosts — align TRUSTED_ORIGINS, cookies, and /api proxy (see FULLSTACK_DEVELOPMENT.md).',
      )
    } else {
      console.log('TOPOLOGY: SERVER_URL and FRONTEND_URL match (same-origin or unified entry).')
    }
  }

  console.log('Hyp staging env check (no secrets shown)')
  if (missing.length) {
    console.log('MISSING:', missing.join(', '))
  } else {
    console.log('REQUIRED_KEYS: ok')
  }
  for (const w of warnings) console.log('WARN:', w)
  process.exit(missing.length ? 1 : 0)
}

main()