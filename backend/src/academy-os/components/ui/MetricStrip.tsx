import type { LucideIcon } from 'lucide-react'
import Link from 'next/link'
import React from 'react'

export type Metric = {
  key: string
  label: string
  value: React.ReactNode
  hint?: string
  href?: string
  icon?: LucideIcon
}

export function MetricStrip({ metrics, label }: { metrics: Metric[]; label: string }) {
  return (
    <section className="os-metric-strip" aria-label={label}>
      {metrics.map((m) => {
        const Icon = m.icon
        const labelNode = (
          <span className="os-metric__label">
            {Icon ? <Icon size={16} strokeWidth={1.75} aria-hidden /> : null}
            {m.label}
          </span>
        )
        return (
          <article key={m.key} className="os-metric">
            {m.href ? (
              <Link href={m.href} className="os-metric__link">
                {labelNode}
              </Link>
            ) : (
              labelNode
            )}
            <span className="os-metric__value">{m.value}</span>
            {m.hint ? <span className="os-metric__hint">{m.hint}</span> : null}
          </article>
        )
      })}
    </section>
  )
}
