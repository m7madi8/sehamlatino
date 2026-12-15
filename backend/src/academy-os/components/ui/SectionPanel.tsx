import React, { useId } from 'react'

type Props = {
  title?: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
  footer?: React.ReactNode
  flush?: boolean
  /** Marks the panel Seham should act on first. */
  priority?: boolean
  className?: string
  children: React.ReactNode
}

export function SectionPanel({ title, description, action, footer, flush, priority, className, children }: Props) {
  const headingId = useId()
  const classes = ['os-panel', priority ? 'os-panel--priority' : '', className].filter(Boolean).join(' ')
  return (
    <section className={classes} aria-labelledby={title ? headingId : undefined}>
      {title || action ? (
        <div className="os-panel__head">
          <div>
            {title ? (
              <h2 className="os-panel__title" id={headingId}>
                {title}
              </h2>
            ) : null}
            {description ? <p className="os-panel__desc">{description}</p> : null}
          </div>
          {action}
        </div>
      ) : null}
      <div className={`os-panel__body${flush ? ' os-panel__body--flush' : ''}`}>{children}</div>
      {footer ? <div className="os-panel__foot">{footer}</div> : null}
    </section>
  )
}
