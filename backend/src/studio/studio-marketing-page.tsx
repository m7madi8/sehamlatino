import { headers } from 'next/headers'
import { notFound } from 'next/navigation'

import { isStudioMarketingPath } from './studio-paths'

/** Body lives in StudioMarketingShell; page exists so App Router serves the URL. */
export default async function StudioMarketingPage() {
  const pathname = (await headers()).get('x-studio-pathname')
  if (pathname && !isStudioMarketingPath(pathname)) {
    notFound()
  }
  return null
}
