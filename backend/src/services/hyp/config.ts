/**
 * Hyp Pay (YaadPay) configuration — server-side only.
 * @see https://developers.hyp.co.il/pay/getting-started/creating-a-payment-page
 */

import { HypError } from '@/services/hyp/errors'
import type { HypHostedPaymentMethods } from '@/services/hyp/types'

export const HYP_PAY_API_BASE = 'https://pay.hyp.co.il/p/'

/** Test terminals start with 00100 per Hyp Pay testing docs. */
export function isHypTestTerminal(masof: string): boolean {
  return String(masof || '').startsWith('00100')
}

export type HypPayConfig = {
  masof: string
  apiKey: string
  apiPassp: string
  environment: 'test' | 'production' | string
  paymentsEnabled: boolean
  returnUrl: string
  pageLang: string
  pageTemplate: string
  allowInstallments: boolean
}

function trim(value: string | undefined): string {
  return String(value || '').trim()
}

export function getHypPayConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): HypPayConfig {
  const masof = trim(env.HYP_TERMINAL_ID || env.HYP_TERMINAL_MASOF)
  const apiKey = trim(env.HYP_API_KEY)
  const apiPassp = trim(env.HYP_API_PASSP || env.HYP_PASSWORD || env.HYP_PASSP)
  const environment = trim(env.HYP_ENVIRONMENT || 'production').toLowerCase()
  const paymentsEnabled = env.HYP_PAYMENTS_ENABLED === 'true'

  return {
    masof,
    apiKey,
    apiPassp,
    environment,
    paymentsEnabled,
    returnUrl: trim(env.HYP_RETURN_URL),
    pageLang: trim(env.HYP_PAGE_LANG) || 'HEB',
    pageTemplate: trim(env.HYP_PAGE_TEMPLATE),
    allowInstallments: env.HYP_ALLOW_INSTALLMENTS === 'true',
  }
}

let cachedConfig: HypPayConfig | null = null

/** Cached config from process.env (clear in tests via resetHypConfigCacheForTests). */
export function getHypPayConfig(): HypPayConfig {
  if (!cachedConfig) {
    cachedConfig = getHypPayConfigFromEnv()
  }
  return cachedConfig
}

export function resetHypConfigCacheForTests(): void {
  if (process.env.APP_ENV === 'test') {
    cachedConfig = null
  }
}

export function isHypPayConfigured(cfg: HypPayConfig = getHypPayConfig()): boolean {
  return Boolean(cfg.masof && cfg.apiKey && cfg.apiPassp)
}

/** Live Hyp Pay sessions are only created when explicitly enabled and credentials exist. */
export function isHypPayOperational(cfg: HypPayConfig = getHypPayConfig()): boolean {
  return cfg.paymentsEnabled && isHypPayConfigured(cfg)
}

export function getHypHostedPaymentMethods(): HypHostedPaymentMethods {
  const cfg = getHypPayConfig()
  return {
    provider: 'hyp',
    hostedPage: true,
    card: true,
    applePay: true,
    googlePay: true,
    bit: true,
    /** Installment cap is set per SIGN from ILS charge tiers; flag reflects product support. */
    installments: true,
  }
}

export function assertHypPayOperational(): void {
  if (!isHypPayOperational()) {
    throw new HypError('Hyp Pay is not enabled or not fully configured', 'HYP_DISABLED')
  }
}

export function assertHypCredentialsPresent(): void {
  if (!isHypPayConfigured()) {
    throw new HypError('Hyp Pay credentials are incomplete', 'HYP_NOT_CONFIGURED')
  }
}