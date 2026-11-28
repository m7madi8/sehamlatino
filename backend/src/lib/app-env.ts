import type { AppEnv } from '@/lib/env'

/** Hostile-facing environments: HTTPS cookies and strict origin checks. */
export function isDeployedEnvironment(appEnv: AppEnv = process.env.APP_ENV as AppEnv): boolean {
  return appEnv === 'production' || appEnv === 'staging'
}

export function isTestEnvironment(appEnv: AppEnv = process.env.APP_ENV as AppEnv): boolean {
  return appEnv === 'test'
}

export function requiresStrictOrigin(appEnv: AppEnv): boolean {
  return isDeployedEnvironment(appEnv)
}