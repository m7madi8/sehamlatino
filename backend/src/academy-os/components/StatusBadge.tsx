import React from 'react'

type Tone = 'ok' | 'warn' | 'muted'

export function StatusBadge({ children, tone = 'muted' }: { children: React.ReactNode; tone?: Tone }) {
  return <span className={`aos-badge aos-badge--${tone}`}>{children}</span>
}