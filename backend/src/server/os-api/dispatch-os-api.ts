import { matchOsApiRoute } from './match-os-api-route'

export async function dispatchOsApi(request: Request, segments: string[] | undefined): Promise<Response> {
  const parts = segments ?? []
  const matched = matchOsApiRoute(parts)
  if (!matched) {
    return Response.json({ error: 'Not found.' }, { status: 404 })
  }

  const method = request.method.toUpperCase()
  const mod = await matched.entry.load()
  const handler = mod[method as keyof typeof mod] as
    | ((request: Request, context?: { params: Promise<Record<string, string>> }) => Promise<Response>)
    | undefined
  if (typeof handler !== 'function') {
    return Response.json({ error: 'Method not allowed.' }, { status: 405 })
  }

  return handler(request, { params: Promise.resolve(matched.params) })
}