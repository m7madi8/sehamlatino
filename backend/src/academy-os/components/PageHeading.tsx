import React from 'react'

export function PageHeading({ title, lead, actions }: { title: string; lead?: string; actions?: React.ReactNode }) {
  return (
    <header style={{ marginBottom: '1.25rem', display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'space-between' }}>
      <div>
        <h1 className="aos-h1">{title}</h1>
        {lead ? <p className="aos-lead" style={{ marginBottom: 0 }}>{lead}</p> : null}
      </div>
      {actions ? <div className="aos-actions">{actions}</div> : null}
    </header>
  )
}