import React from 'react'

import { getOsLocale } from '@/academy-os/auth/session'
import { dir } from '@/academy-os/i18n/messages'

import './academy-os.css'

export const metadata = {
  title: 'SEHAM Academy OS',
  description: 'Seham Latino academy operations console',
}

export default async function AcademyOsRootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getOsLocale()
  const direction = dir(locale)

  return (
    <html lang={locale} dir={direction}>
      <body style={{ margin: 0 }}>
        <div className="aos-root" dir={direction}>
          {children}
        </div>
      </body>
    </html>
  )
}