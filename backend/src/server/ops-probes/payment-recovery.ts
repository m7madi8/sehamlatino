import config from '@/payload.config'
import { getPayload } from 'payload'

import { jsonError } from '@/lib/api-response'
import { authorizeWorker } from '@/server/ops-probes/worker-auth'
import { runHypPaymentRecoveryWorker } from '@/services/hyp-payment-recovery-worker'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  if (!authorizeWorker(request)) {
    return jsonError('Unauthorized.', 401, 'worker_unauthorized')
  }

  const payload = await getPayload({ config: await config })
  const summary = await runHypPaymentRecoveryWorker(payload)
  return Response.json(
    { status: 'ok', summary },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  )
}