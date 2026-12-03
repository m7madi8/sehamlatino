'use client'

import React, { useRef } from 'react'

export type TabItem<Id extends string> = { id: Id; label: string }

type Props<Id extends string> = {
  idBase: string
  label: string
  tabs: TabItem<Id>[]
  value: Id
  onChange: (id: Id) => void
  dir: 'rtl' | 'ltr'
}

export function tabPanelId(idBase: string, id: string): string {
  return `${idBase}-panel-${id}`
}

export function tabId(idBase: string, id: string): string {
  return `${idBase}-tab-${id}`
}

/** WAI-ARIA tabs with roving tabindex; arrow keys follow reading direction. */
export function Tabs<Id extends string>({ idBase, label, tabs, value, onChange, dir }: Props<Id>) {
  const listRef = useRef<HTMLDivElement>(null)

  const focusTab = (index: number) => {
    const next = tabs[(index + tabs.length) % tabs.length]
    if (!next) return
    onChange(next.id)
    listRef.current?.querySelector<HTMLButtonElement>(`#${CSS.escape(tabId(idBase, next.id))}`)?.focus()
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const forward = dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight'
    const backward = dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft'
    if (event.key === forward) focusTab(index + 1)
    else if (event.key === backward) focusTab(index - 1)
    else if (event.key === 'Home') focusTab(0)
    else if (event.key === 'End') focusTab(tabs.length - 1)
    else return
    event.preventDefault()
  }

  return (
    <div className="os-tabs" role="tablist" aria-label={label} ref={listRef}>
      {tabs.map((tab, index) => {
        const selected = tab.id === value
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={tabId(idBase, tab.id)}
            className="os-tab"
            aria-selected={selected}
            aria-controls={tabPanelId(idBase, tab.id)}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            {tab.label}
          </button>
        )
      })}
    </div>
  )
}

export function TabPanel({
  idBase,
  id,
  hidden,
  children,
}: {
  idBase: string
  id: string
  hidden: boolean
  children: React.ReactNode
}) {
  return (
    <div
      role="tabpanel"
      id={tabPanelId(idBase, id)}
      aria-labelledby={tabId(idBase, id)}
      hidden={hidden}
      tabIndex={0}
      className="os-tab-panel"
    >
      {hidden ? null : children}
    </div>
  )
}
