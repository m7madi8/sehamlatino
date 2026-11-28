import { getAllowedOrigins } from '@/lib/env'

export function isOriginAllowed(request: Request): boolean {
  const origin = request.headers.get('origin')
  if (!origin) {
    return process.env.APP_ENV !== 'production'
  }
  return getAllowedOrigins().includes(origin)
}