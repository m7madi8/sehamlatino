import {
  healthGET,
  notificationsPOST,
  paymentRecoveryPOST,
  readyGET,
} from '@/server/ops-probes/handlers'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
/** Vercel cron notification worker (rewritten from /api/internal/workers/notifications). */
export const maxDuration = 300

type Params = { params: Promise<{ target: string }> }

export async function GET(request: Request, { params }: Params) {
  const { target } = await params
  if (target === 'health') return healthGET()
  if (target === 'ready') return readyGET()
  return Response.json({ error: 'Not found.' }, { status: 404 })
}

export async function POST(request: Request, { params }: Params) {
  const { target } = await params
  if (target === 'notifications') return notificationsPOST(request)
  if (target === 'payment-recovery') return paymentRecoveryPOST(request)
  return Response.json({ error: 'Not found.' }, { status: 404 })
}