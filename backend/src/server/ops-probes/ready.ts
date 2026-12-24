import { getEnv } from '@/lib/env'
import { checkDatabaseConnection } from '@/lib/db-health'

export const dynamic = 'force-dynamic'

export async function GET() {
  const { APP_ENV } = getEnv()
  const db = await checkDatabaseConnection()

  if (!db.ok) {
    return Response.json(
      {
        status: 'not_ready',
        service: 'seham-academy-os',
        environment: APP_ENV,
        checks: {
          database: 'failed',
        },
        timestamp: new Date().toISOString(),
      },
      {
        status: 503,
        headers: {
          'Cache-Control': 'no-store',
        },
      },
    )
  }

  return Response.json(
    {
      status: 'ready',
      service: 'seham-academy-os',
      environment: APP_ENV,
      checks: {
        database: 'ok',
        databaseLatencyMs: db.latencyMs,
      },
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