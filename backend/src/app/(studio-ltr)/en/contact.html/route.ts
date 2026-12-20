import { NextResponse } from 'next/server'

/** Temporarily unpublished — restore this route to show the contact page again. */
export function GET(request: Request) {
  return NextResponse.redirect(new URL('/en/index.html', request.url), 307)
}
