import { headers } from 'next/headers'
import type { ReactNode } from 'react'

import SectionReveal from '@/components/SectionReveal'
import { loadStudioHomePage } from './load-studio-home-page'
import { resolveStudioSourceFile } from './studio-paths'

type Props = {
  children: ReactNode
  /** Fallback when middleware did not set x-studio-pathname (dev/tests). */
  defaultPathname: string
}

export async function StudioMarketingShell({ children, defaultPathname }: Props) {
  const h = await headers()
  const pathname = h.get('x-studio-pathname') ?? defaultPathname
  const sourceFile = resolveStudioSourceFile(pathname)
  const doc = loadStudioHomePage(sourceFile)

  return (
    <html dir={doc.dir} lang={doc.lang} suppressHydrationWarning>
      <head
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: doc.headInnerHtml }}
      />
      <body className={doc.bodyClass} suppressHydrationWarning>
        <div
          className="studio-marketing-html-fragment"
          dangerouslySetInnerHTML={{ __html: doc.bodyHtml }}
          style={{ display: 'contents' }}
          suppressHydrationWarning
        />
        <SectionReveal />
        {children}
      </body>
    </html>
  )
}