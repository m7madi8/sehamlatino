import {
  getHypPayConfig,
  isHypPayConfigured,
  isHypTestTerminal,
} from '@/services/hyp/config'
import { HypError } from '@/services/hyp/errors'

const ALLOWED = new Set(['development', 'staging', 'production', 'test'])

export type DeploymentMode = 'development' | 'staging' | 'production' | 'test'

function readExplicitDeploymentModeEnv(): DeploymentMode | null {
  const raw = String(
    process.env.SEHAM_DEPLOYMENT_MODE || process.env.DEPLOYMENT_MODE || '',
  )
    .trim()
    .toLowerCase()
  if (!raw) return null
  if (!ALLOWED.has(raw)) return null
  return raw as DeploymentMode
}

/**
 * Aligns with Seham `APP_ENV` when deployment mode is not set explicitly.
 */
export function resolveDeploymentMode(): DeploymentMode {
  const explicit = readExplicitDeploymentModeEnv()
  if (explicit) return explicit

  const appEnv = String(process.env.APP_ENV || '').trim().toLowerCase()
  if (appEnv === 'development' || appEnv === 'test' || appEnv === 'staging' || appEnv === 'production') {
    return appEnv
  }

  if (process.env.NODE_ENV === 'production') {
    const vercel = String(process.env.VERCEL_ENV || '').trim().toLowerCase()
    if (vercel === 'production') return 'production'
    if (vercel === 'preview' || vercel === 'development') return 'staging'
    return 'production'
  }

  return 'development'
}

function validateExplicitDeploymentModeEnv(): { ok: true } | { ok: false; code: HypError['code'] } {
  const seham = String(process.env.SEHAM_DEPLOYMENT_MODE || '').trim().toLowerCase()
  const dep = String(process.env.DEPLOYMENT_MODE || '').trim().toLowerCase()
  if (seham && dep && seham !== dep) {
    return { ok: false, code: 'DEPLOYMENT_MODE_CONFLICT' }
  }
  const raw = seham || dep
  if (raw && !ALLOWED.has(raw)) {
    return { ok: false, code: 'DEPLOYMENT_MODE_INVALID' }
  }
  return { ok: true }
}

export function validateDeploymentModeForPayments(): { ok: true; mode: DeploymentMode } | { ok: false; code: HypError['code'] } {
  const conflict = validateExplicitDeploymentModeEnv()
  if (!conflict.ok) return conflict

  const explicit = readExplicitDeploymentModeEnv()
  const mode = resolveDeploymentMode()

  if (process.env.NODE_ENV === 'production') {
    const vercel = String(process.env.VERCEL_ENV || '').trim().toLowerCase()
    if (!explicit && !vercel) {
      return { ok: false, code: 'DEPLOYMENT_MODE_REQUIRED' }
    }
  }

  return { ok: true, mode }
}

/**
 * Hyp Pay staging/production terminal guard (test Masof prefix 00100).
 */
export function validateHypTerminalForDeployment(): { ok: true } | { ok: false; code: HypError['code'] } {
  if (!isHypPayConfigured()) {
    return { ok: false, code: 'HYP_NOT_CONFIGURED' }
  }

  const deployment = validateDeploymentModeForPayments()
  if (!deployment.ok) {
    return { ok: false, code: deployment.code }
  }

  const mode = deployment.mode
  const { masof } = getHypPayConfig()
  const testTerminal = isHypTestTerminal(masof)

  if (mode === 'staging' || mode === 'development' || mode === 'test') {
    if (!testTerminal) {
      return { ok: false, code: 'HYP_LIVE_TERMINAL_FORBIDDEN' }
    }
    return { ok: true }
  }

  if (mode === 'production') {
    if (testTerminal) {
      return { ok: false, code: 'HYP_TEST_TERMINAL_IN_PRODUCTION' }
    }
    return { ok: true }
  }

  return { ok: false, code: 'DEPLOYMENT_MODE_INVALID' }
}

export function assertHypPaymentDeploymentAllowed(): void {
  const result = validateHypTerminalForDeployment()
  if (!result.ok) {
    throw new HypError('Hyp Pay is not allowed in this deployment configuration', result.code)
  }
}