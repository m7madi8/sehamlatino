import { StudioMarketingShell } from '@/studio/studio-marketing-shell'
import type { ReactNode } from 'react'

export default function StudioHomeEnDocumentLayout({ children }: { children: ReactNode }) {
  return <StudioMarketingShell defaultPathname="/en">{children}</StudioMarketingShell>
}