import { NextResponse } from 'next/server'

export function GET(request: Request) {
  return NextResponse.redirect(new URL('/en/index.html?membership=open', request.url), 307)
}