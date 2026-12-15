import type { Metadata, Viewport } from 'next'
import { Aref_Ruqaa, Jost, Tajawal } from 'next/font/google'
import React from 'react'

import '@/gift-landing/gift-landing.css'

const arefRuqaa = Aref_Ruqaa({
  subsets: ['arabic', 'latin'],
  weight: ['400', '700'],
  display: 'swap',
  variable: '--gl-font-display',
})

const tajawal = Tajawal({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '700'],
  display: 'swap',
  variable: '--gl-font-body',
})

const jost = Jost({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600'],
  display: 'swap',
  variable: '--gl-font-latin',
})

/** Gift links are private bearer URLs: never indexed, never leaked through Referer. */
export const metadata: Metadata = {
  title: 'Seham Latino — Gift',
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
  icons: { icon: '/brand/favicon.png' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#2a0710',
}

export default function GiftRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className={`${arefRuqaa.variable} ${tajawal.variable} ${jost.variable}`} style={{ height: '100%' }}>
      <body style={{ margin: 0, height: '100%', background: '#2a0710' }}>{children}</body>
    </html>
  )
}
