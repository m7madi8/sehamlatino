import { timingSafeEqual } from 'node:crypto'

import config from '@/payload.config'
import { getEnv } from '@/lib/env'
import { jsonError } from '@/lib/api-response'
import { runNotificationWorker } from '@/services/notification-worker'
import { getPayload } from 'payload'

export const dynamic = 'force-dynamic'
/** Hobby max 300s (Fluid compute); batch + Resend I/O must finish within this window. */
export const maxDuration = 300

function safeEqualSecret(token: string, secret: string): boolean {
  if (token.length === 0 || secret.length === 0) return false
  if (token.length !== secret.length) return false
  return timingSafeEqual(Buffer.from(token), Buffer.from(secret))
}

function configuredWorkerSecrets(): string[] {
  const env = getEnv()
  const worker = env.NOTIFICATION_WORKER_SECRET?.trim()
  const cron = process.env.CRON_SECRET?.trim()
  const secrets: string[] = []
  if (worker) secrets.push(worker)
  if (cron && !secrets.includes(cron)) secrets.push(cron)
  return secrets
}

function authorizeWorker(request: Request): boolean {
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

export async function POST(request: Request) {
  if (!authorizeWorker(request)) {
    return jsonError('Unauthorized.', 401, 'worker_unauthorized')
  }

  const payload = await getPayload({ config: await config })
  const summary = await runNotificationWorker(payload)
  return Response.json(
    { status: 'ok', summary },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  )
}