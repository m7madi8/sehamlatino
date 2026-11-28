import config from '@/payload.config'
import { getEnv } from '@/lib/env'
import { jsonError } from '@/lib/api-response'
import { runNotificationWorker } from '@/services/notification-worker'
import { getPayload } from 'payload'

export const dynamic = 'force-dynamic'

function authorizeWorker(request: Request): boolean {
  const env = getEnv()
  if (!env.NOTIFICATION_WORKER_SECRET) {
    return false
  }
  const header = request.headers.get('authorization')
  if (!header?.startsWith('Bearer ')) {
    return false
  }
  const token = header.slice('Bearer '.length).trim()
  return token.length > 0 && token === env.NOTIFICATION_WORKER_SECRET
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