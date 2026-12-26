import { timingSafeEqual } from 'node:crypto'

import { getEnv } from '@/lib/env'

function safeEqualSecret(token: string, secret: string): boolean {
  if (token.length === 0 || secret.length === 0) return false
  if (token.length !== secret.length) return false
  return timingSafeEqual(Buffer.from(token), Buffer.from(secret))
}

export function configuredWorkerSecrets(): string[] {
  const env = getEnv()
  const worker = env.NOTIFICATION_WORKER_SECRET?.trim()
  const cron = process.env.CRON_SECRET?.trim()
  const secrets: string[] = []
  if (worker) secrets.push(worker)
  if (cron && !secrets.includes(cron)) secrets.push(cron)
  return secrets
}

export function authorizeWorker(request: Request): boolean {
  const secrets = configuredWorkerSecrets()
  if (secrets.length === 0) {
    return false
  }
  const header = request.headers.get('authorization')
  if (!header?.startsWith('Bearer ')) {
    return false
  }
  const token = header.slice('Bearer '.length).trim()
  return secrets.some((secret) => safeEqualSecret(token, secret))
}