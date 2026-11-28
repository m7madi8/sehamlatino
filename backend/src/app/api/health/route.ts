import { getEnv } from '@/lib/env'

export const dynamic = 'force-dynamic'

export async function GET() {
  const { APP_ENV } = getEnv()

  return Response.json(
    {
      status: 'ok',
      service: 'seham-academy-os',
      environment: APP_ENV,
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
      },
    },
  )
}