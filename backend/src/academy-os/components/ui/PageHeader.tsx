import { ChevronLeft } from 'lucide-react'
import Link from 'next/link'
import React from 'react'

type Props = {
  title: React.ReactNode
  description?: React.ReactNode
  back?: { href: string; label: string }
  meta?: React.ReactNode
  actions?: React.ReactNode
}

export function PageHeader({ title, description, back, meta, actions }: Props) {
  return (
    <header className="os-page-header">
      <div className="os-page-header__main">
        {back ? (
          <Link href={back.href} prefetch className="os-page-header__back">
            <ChevronLeft size={16} aria-hidden />
            {back.label}
          </Link>
        ) : null}
        <h1 className="os-page-header__title">{title}</h1>
        {description ? <p className="os-page-header__desc">{description}</p> : null}
        {meta ? <div className="os-page-header__meta os-cluster">{meta}</div> : null}
      </div>
      {actions ? <div className="os-page-header__actions">{actions}</div> : null}
    </header>
  )
}
