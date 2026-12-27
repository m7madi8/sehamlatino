import config from '@/payload.config'
import { jsonError } from '@/lib/api-response'
import { authorizeWorker } from '@/server/ops-probes/worker-auth'
import { runNotificationWorker } from '@/services/notification-worker'
import { getPayload } from 'payload'

export const dynamic = 'force-dynamic'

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