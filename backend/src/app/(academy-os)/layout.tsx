import { IBM_Plex_Sans_Arabic } from 'next/font/google'
import React from 'react'

import { getOsLocale } from '@/academy-os/auth/session'
import { dir } from '@/academy-os/i18n/messages'

import './academy-os.css'

const plex = IBM_Plex_Sans_Arabic({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--os-font-plex',
})

export const metadata = {
  title: {
    default: 'SEHAM Academy OS — Management Platform',
    template: '%s — SEHAM Academy OS',
  },
  description: 'Seham Latino Academy — نظام إدارة أكاديمية سهام',
  icons: {
    icon: '/brand/favicon.png',
  },
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover' as const,
}

export default async function AcademyOsRootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getOsLocale()
  const direction = dir(locale)

  return (
    <html lang={locale} dir={direction} className={plex.variable} suppressHydrationWarning>
      <body style={{ margin: 0 }} suppressHydrationWarning>
        <div className="aos-root" dir={direction}>
          {children}
        </div>
      </body>
    </html>
  )
}
