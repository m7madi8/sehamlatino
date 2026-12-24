import { dispatchAcademyV1 } from '@/server/academy-v1/dispatch-academy-v1'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ segments?: string[] }> }

async function handle(request: Request, { params }: Params): Promise<Response> {
  const { segments } = await params
  return dispatchAcademyV1(request, segments)
}

export const GET = handle
export const POST = handle
export const PUT = handle
export const PATCH = handle
export const DELETE = handle
export const OPTIONS = handle