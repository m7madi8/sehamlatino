import { dispatchOsApi } from '@/server/os-api/dispatch-os-api'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ segments?: string[] }> }

async function handle(request: Request, { params }: Params): Promise<Response> {
  const { segments } = await params
  return dispatchOsApi(request, segments)
}

export const GET = handle
export const POST = handle
export const PUT = handle
export const PATCH = handle
export const DELETE = handle
export const OPTIONS = handle