import { NextResponse } from 'next/server'

/** Temporarily unpublished — restore this route to show the accessibility statement again. */
export function GET(request: Request) {
  return NextResponse.redirect(new URL('/index.html', request.url), 307)
}
