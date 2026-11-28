import React from 'react'

export function PageHeading({ title, lead, actions }: { title: string; lead?: string; actions?: React.ReactNode }) {
  return (
    <header className="os-page-intro">
      <div>
        <h1 className="aos-h1">{title}</h1>
        {lead ? <p className="aos-lead" style={{ marginBottom: 0 }}>{lead}</p> : null}
      </div>
      {actions ? <div className="aos-actions">{actions}</div> : null}
    </header>
  )
}