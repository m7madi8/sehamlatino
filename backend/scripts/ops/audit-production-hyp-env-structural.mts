/**
 * Structural Hyp production env audit — never prints secret values.
 * Usage: dotenv -e .env.production.audit -- npx tsx scripts/ops/audit-production-hyp-env-structural.mts
 */
import { config as loadEnv } from 'dotenv'
import path from 'node:path'

import {
  getHypPayConfigFromEnv,
  isHypPayConfigured,
  isHypTestTerminal,
} from '../../src/services/hyp/config.js'
import {
  resolveDeploymentMode,
  validateHypTerminalForDeployment,
} from '../../src/services/hyp/deployment-guard.js'

loadEnv({ path: path.resolve(import.meta.dirname, '../../.env.production.audit') })

const env = process.env

function maskTerminal(masof: string): string {
  const m = masof.trim()
  if (m.length <= 5) return `len=${m.length}`
  return `${m.slice(0, 5)}…${m.slice(-2)} (len=${m.length})`
}

function keyLen(key: string): number {
  return (env[key] || '').trim().length
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).host
  } catch {
    return null
  }
}

const cfg = getHypPayConfigFromEnv(env)
const deploymentMode = resolveDeploymentMode()
const terminalGuard = validateHypTerminalForDeployment()

const report = {
  PAYMENT_PROVIDER: env.PAYMENT_PROVIDER?.trim() || '(unset)',
  HYP_PAYMENTS_ENABLED: env.HYP_PAYMENTS_ENABLED?.trim() || '(unset)',
  APP_ENV: env.APP_ENV?.trim() || '(unset)',
  VERCEL_ENV: env.VERCEL_ENV?.trim() || '(unset)',
  SEHAM_DEPLOYMENT_MODE: env.SEHAM_DEPLOYMENT_MODE?.trim() || '(unset)',
  HYP_ENVIRONMENT: env.HYP_ENVIRONMENT?.trim() || '(unset — code default: production)',
  HYP_TERMINAL_ID: cfg.masof ? { masked: maskTerminal(cfg.masof), isTestPrefix00100: isHypTestTerminal(cfg.masof) } : 'MISSING',
  HYP_API_KEY: keyLen('HYP_API_KEY') > 0 ? `present (len=${keyLen('HYP_API_KEY')})` : 'MISSING',
  HYP_API_PASSP: keyLen('HYP_API_PASSP') > 0 ? `present (len=${keyLen('HYP_API_PASSP')})` : 'MISSING',
  HYP_RETURN_URL: cfg.returnUrl || 'MISSING',
  HYP_RETURN_URL_host: cfg.returnUrl ? hostOf(cfg.returnUrl) : null,
  SERVER_URL: env.SERVER_URL?.trim() || 'MISSING',
  SERVER_URL_host: env.SERVER_URL ? hostOf(env.SERVER_URL) : null,
  FRONTEND_URL: env.FRONTEND_URL?.trim() || 'MISSING',
  TRUSTED_ORIGINS_present: Boolean(env.TRUSTED_ORIGINS?.trim()),
  HYP_API_BASE: 'https://pay.hyp.co.il/p/',
  configured: isHypPayConfigured(cfg),
  operational: cfg.paymentsEnabled && isHypPayConfigured(cfg),
  resolvedDeploymentMode: deploymentMode,
  terminalDeploymentGuard: terminalGuard.ok ? 'ok' : terminalGuard.code,
  returnUrlPathOk: cfg.returnUrl.endsWith('/api/academy/v1/payment/hyp/return'),
  returnHostMatchesServer:
    cfg.returnUrl && env.SERVER_URL
      ? hostOf(cfg.returnUrl) === hostOf(env.SERVER_URL)
      : null,
  signRequestIncludesReturnUrl: false,
  portalSuccessUrlMustMatchHYP_RETURN_URL:
    'Hyp hosted SIGN does not send Success URL — merchant portal terminal setting must match HYP_RETURN_URL exactly.',
}

console.log(JSON.stringify(report, null, 2))
process.exit(terminalGuard.ok && report.operational && report.returnUrlPathOk ? 0 : 1)