import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

import type { AppEnv } from '@/lib/env'

/** API + ops probes often use 127.0.0.1 in Playwright; HTML pages still canonicalize to localhost. */
export function shouldSkipLoopbackCanonicalRedirect(pathname: string): boolean {
  return pathname.startsWith('/api/')
}

/** Dev/test only: 127.0.0.1 and localhost do not share cookies — canonicalize to localhost. */
export function loopbackCanonicalRedirect(request: NextRequest): NextResponse | null {
  const appEnv = process.env.APP_ENV as AppEnv | undefined
  if (appEnv !== 'development' && appEnv !== 'test') return null

  if (process.env.PLAYWRIGHT_TEST === '1') return null

  if (shouldSkipLoopbackCanonicalRedirect(request.nextUrl.pathname)) return null

  const host = request.headers.get('host') ?? ''
  if (!host.startsWith('127.0.0.1')) return null

  const url = request.nextUrl.clone()
  url.hostname = 'localhost'
  return NextResponse.redirect(url, 307)
}

import { isStudioMarketingPath, STUDIO_HTML_PATHS } from '@/studio/studio-paths'

export function middleware(request: NextRequest) {
  const loopback = loopbackCanonicalRedirect(request)
  if (loopback) return loopback

  const { pathname } = request.nextUrl

  if (pathname === '/api/health' || pathname === '/api/ready') {
    const url = request.nextUrl.clone()
    url.pathname = pathname === '/api/health' ? '/api/ops/health' : '/api/ops/ready'
    return NextResponse.rewrite(url)
  }
  if (pathname === '/api/internal/workers/notifications') {
    const url = request.nextUrl.clone()
    url.pathname = '/api/ops/notifications'
    return NextResponse.rewrite(url)
  }
  if (pathname === '/api/internal/workers/payment-recovery') {
    const url = request.nextUrl.clone()
    url.pathname = '/api/ops/payment-recovery'
    return NextResponse.rewrite(url)
  }
  if (pathname === '/api/graphql-playground') {
    const url = request.nextUrl.clone()
    url.pathname = '/api/graphql'
    return NextResponse.rewrite(url)
  }

  if (
    pathname.startsWith('/api') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/os') ||
    pathname.startsWith('/_next')
  ) {
    return NextResponse.next()
  }

  if (isStudioMarketingPath(pathname)) {
    const requestHeaders = new Headers(request.headers)
    requestHeaders.set('x-studio-pathname', pathname)
    return NextResponse.next({ request: { headers: requestHeaders } })
  }

  if (!pathname.endsWith('.html')) {
    const requestHeaders = new Headers(request.headers)
    requestHeaders.set('x-studio-pathname', pathname)
    return NextResponse.next({ request: { headers: requestHeaders } })
  }

  const url = request.nextUrl.clone()
  url.pathname = '/404.html'
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-studio-pathname', '/404.html')
  return NextResponse.rewrite(url, { request: { headers: requestHeaders } })
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}