import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

/** Migrated marketing `.html` paths (must match URL_ROUTE_MAP + index aliases). */
const STUDIO_HTML_PATHS = new Set([
  '/index.html',
  '/about.html',
  '/online-course.html',
  '/courses.html',
  '/classes.html',
  '/classes-individual.html',
  '/classes-groups.html',
  '/classes-couples.html',
  '/coaching.html',
  '/self-training.html',
  '/faq.html',
  '/contact.html',
  '/videos.html',
  '/privacy.html',
  '/accessibility.html',
  '/account.html',
  '/library.html',
  '/lesson.html',
  '/register.html',
  '/checkout.html',
  '/gift.html',
  '/redeem-gift.html',
  '/membership.html',
  '/404.html',
  '/en/index.html',
  '/en/about.html',
  '/en/online-course.html',
  '/en/courses.html',
  '/en/classes.html',
  '/en/classes-individual.html',
  '/en/classes-groups.html',
  '/en/classes-couples.html',
  '/en/coaching.html',
  '/en/self-training.html',
  '/en/faq.html',
  '/en/contact.html',
  '/en/videos.html',
  '/en/privacy.html',
  '/en/accessibility.html',
  '/en/account.html',
  '/en/library.html',
  '/en/lesson.html',
  '/en/register.html',
  '/en/checkout.html',
  '/en/gift.html',
  '/en/redeem-gift.html',
  '/en/membership.html',
])

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  if (!pathname.endsWith('.html')) {
    return NextResponse.next()
  }
  if (
    pathname.startsWith('/api') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/os') ||
    pathname.startsWith('/_next')
  ) {
    return NextResponse.next()
  }
  if (STUDIO_HTML_PATHS.has(pathname)) {
    return NextResponse.next()
  }

  const url = request.nextUrl.clone()
  url.pathname = '/404.html'
  return NextResponse.rewrite(url)
}

export const config = {
  matcher: ['/((?!api|admin|os|_next|favicon.ico).*)'],
}