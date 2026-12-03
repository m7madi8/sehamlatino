import React from 'react'

import type { OsLocale } from '@/academy-os/i18n/messages'
import { statusLabel, type BadgeTone, type StatusDomain } from '@/academy-os/lib/status-labels'

export function StatusBadge({ tone = 'neutral', children }: { tone?: BadgeTone; children: React.ReactNode }) {
  return (
    <span className={`os-badge os-badge--${tone}`}>
      <span className="os-badge__dot" aria-hidden />
      {children}
    </span>
  )
}

export function EnumBadge({
  domain,
  value,
  locale,
}: {
  domain: StatusDomain
  value: string | null | undefined
  locale: OsLocale
}) {
  const { label, tone } = statusLabel(domain, value, locale)
  return <StatusBadge tone={tone}>{label}</StatusBadge>
}
