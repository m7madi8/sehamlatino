import { CircleCheck, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import React from 'react'

import { StatusBadge } from '@/academy-os/components/ui/StatusBadge'
import type { BadgeTone } from '@/academy-os/lib/status-labels'

export type AttentionItem = {
  id: string
  tone: 'warning' | 'danger' | 'info'
  icon: LucideIcon
  title: string
  text: string
  badge?: { label: string; tone: BadgeTone }
  action?: { href: string; label: string }
}

export function AttentionCenter({ items, allClearLabel }: { items: AttentionItem[]; allClearLabel: string }) {
  if (!items.length) {
    return (
      <p className="os-all-clear">
        <CircleCheck size={18} aria-hidden />
        {allClearLabel}
      </p>
    )
  }
  return (
    <ul className="os-attention-list">
      {items.map((item) => {
        const Icon = item.icon
        return (
          <li key={item.id} className={`os-attention-item os-attention-item--${item.tone}`}>
            <span className="os-attention-item__icon" aria-hidden>
              <Icon size={16} strokeWidth={1.9} />
            </span>
            <div>
              <p className="os-attention-item__title">
                {item.title}
                {item.badge ? <StatusBadge tone={item.badge.tone}>{item.badge.label}</StatusBadge> : null}
              </p>
              <p className="os-attention-item__text">{item.text}</p>
            </div>
            {item.action ? (
              <Link href={item.action.href} className="os-btn os-btn--secondary os-btn--sm os-attention-item__action">
                {item.action.label}
              </Link>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}
