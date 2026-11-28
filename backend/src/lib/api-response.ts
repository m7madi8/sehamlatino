export type ApiErrorBody = {
  error: string
  code?: string
  details?: Record<string, unknown>
}

export function jsonOk<T extends Record<string, unknown>>(
  data: T,
  status = 200,
  extraHeaders?: HeadersInit,
): Response {
  return Response.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  })
}

export function jsonError(
  message: string,
  status: number,
  code?: string,
  details?: Record<string, unknown>,
): Response {
  const body: ApiErrorBody = { error: message }
  if (code) body.code = code
  if (details) body.details = details

  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store',
    },
  })
}

/** Generic auth failure — avoids account enumeration. */
export const AUTH_GENERIC_MSG = 'Invalid email or password.'