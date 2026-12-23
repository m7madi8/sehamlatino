import { StudioMarketingShell } from '@/studio/studio-marketing-shell'
import type { ReactNode } from 'react'

export default function StudioRtlDocumentLayout({ children }: { children: ReactNode }) {
  return <StudioMarketingShell defaultPathname="/">{children}</StudioMarketingShell>
}