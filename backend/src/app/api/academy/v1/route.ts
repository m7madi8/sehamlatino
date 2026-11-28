import { getEnv } from '@/lib/env'

/**
 * Academy business API namespace (Phase 03+).
 * Payload REST remains under /api/{collection}; GraphQL under /api/graphql.
 */
export const dynamic = 'force-dynamic'

export async function GET() {
  const { SERVER_URL } = getEnv()

  return Response.json(
    {
      name: 'Seham Academy OS',
      apiVersion: 'v1',
      namespace: '/api/academy/v1',
      documentation: `${SERVER_URL}/api/academy/v1`,
      payloadRest: `${SERVER_URL}/api`,
      admin: `${SERVER_URL}/admin`,
      auth: `${SERVER_URL}/api/academy/v1/auth`,
      note: 'Student auth under /api/academy/v1/auth/*; Payload admin auth remains under /api/users.',
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
      },
    },
  )
}