import configPromise from '@payload-config'
import { getEnv } from '@/lib/env'

/** Proxies to Payload REST auth routes so cookie handling stays framework-native. */
export async function proxyPayloadCollectionPost(
  request: Request,
  collection: string,
  operation: string,
  jsonBody?: unknown,
): Promise<Response> {
  const { SERVER_URL } = getEnv()
  const target = new URL(`/api/${collection}/${operation}`, SERVER_URL)

  const headers = new Headers({
    'Content-Type': 'application/json',
  })

  const cookie = request.headers.get('cookie')
  if (cookie) headers.set('cookie', cookie)

  const origin = request.headers.get('origin')
  if (origin) headers.set('origin', origin)

  const body =
    jsonBody !== undefined
      ? JSON.stringify(jsonBody)
      : JSON.stringify(await request.json().catch(() => ({})))

  const upstream = await fetch(target, {
    method: 'POST',
    headers,
    body,
    cache: 'no-store',
  })

  const text = await upstream.text()
  const responseHeaders = new Headers()
  responseHeaders.set('Cache-Control', 'no-store')

  const setCookies =
    typeof upstream.headers.getSetCookie === 'function'
      ? upstream.headers.getSetCookie()
      : []

  if (setCookies.length === 0) {
    const single = upstream.headers.get('set-cookie')
    if (single) setCookies.push(single)
  }

  for (const c of setCookies) {
    responseHeaders.append('Set-Cookie', c)
  }

  const contentType = upstream.headers.get('content-type')
  if (contentType) responseHeaders.set('content-type', contentType)

  return new Response(text, {
    status: upstream.status,
    headers: responseHeaders,
  })
}

export async function proxyPayloadCollectionGet(
  request: Request,
  collection: string,
  path: string,
): Promise<Response> {
  const { SERVER_URL } = getEnv()
  const target = new URL(`/api/${collection}/${path}`, SERVER_URL)

  const headers = new Headers()
  const cookie = request.headers.get('cookie')
  if (cookie) headers.set('cookie', cookie)

  const upstream = await fetch(target, {
    method: 'GET',
    headers,
    cache: 'no-store',
  })

  const text = await upstream.text()
  const responseHeaders = new Headers({ 'Cache-Control': 'no-store' })
  const contentType = upstream.headers.get('content-type')
  if (contentType) responseHeaders.set('content-type', contentType)

  return new Response(text, {
    status: upstream.status,
    headers: responseHeaders,
  })
}

export async function getPayloadInstance() {
  const config = await configPromise
  const { getPayload } = await import('payload')
  return getPayload({ config })
}