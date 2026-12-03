import { CircleAlert, Inbox, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import React from 'react'

type Props = {
  title: string
  text?: string
  icon?: LucideIcon
  action?: { href: string; label: string }
  compact?: boolean
}

export function EmptyState({ title, text, icon: Icon = Inbox, action, compact }: Props) {
  return (
    <div className={`os-empty${compact ? ' os-empty--compact' : ''}`}>
      <span className="os-empty__icon" aria-hidden>
        <Icon size={20} strokeWidth={1.75} />
      </span>
      <p className="os-empty__title">{title}</p>
      {text ? <p className="os-empty__text">{text}</p> : null}
      {action ? (
        <Link href={action.href} className="os-btn os-btn--secondary os-btn--sm os-empty__action">
          {action.label}
        </Link>
      ) : null}
    </div>
  )
}

export function ErrorState({ title, text }: { title: string; text?: string }) {
  return (
    <div className="os-error-state" role="alert">
      <span className="os-error-state__icon" aria-hidden>
        <CircleAlert size={20} strokeWidth={1.75} />
      </span>
      <p className="os-error-state__title">{title}</p>
      {text ? <p className="os-error-state__text">{text}</p> : null}
    </div>
  )
}
