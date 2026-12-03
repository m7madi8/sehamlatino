import Link from 'next/link'
import React from 'react'

import { t, tf, type OsLocale } from '@/academy-os/i18n/messages'

type Props = {
  locale: OsLocale
  action: string
  label: string
  activeCount: number
  /** False when the unfiltered collection is empty — there is nothing to narrow down. */
  hasRecords?: boolean
  children: React.ReactNode
}

/** A plain GET form so filters live in the URL and work without JavaScript. */
export function FilterBar({ locale, action, label, activeCount, hasRecords = true, children }: Props) {
  if (!hasRecords && activeCount === 0) return null
  return (
    <form method="get" action={action} className="os-filter-bar" role="search" aria-label={label}>
      {children}
      <div className="os-filter-bar__actions">
        <button type="submit" className="os-btn os-btn--secondary">
          {t(locale, 'apply')}
        </button>
        {activeCount > 0 ? (
          <>
            <Link href={action} className="os-btn os-btn--quiet">
              {t(locale, 'clearFilters')}
            </Link>
            <span className="os-filter-bar__count">{tf(locale, 'filtersActive', { n: activeCount })}</span>
          </>
        ) : null}
      </div>
    </form>
  )
}

type SelectFilterProps = {
  id: string
  name: string
  label: string
  value?: string
  allLabel: string
  options: { value: string; label: string }[]
}

export function SelectFilter({ id, name, label, value, allLabel, options }: SelectFilterProps) {
  return (
    <div className="os-field">
      <label className="os-field__label" htmlFor={id}>
        {label}
      </label>
      <select id={id} name={name} defaultValue={value ?? ''} className="os-select">
        <option value="">{allLabel}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  )
}

export function countActive(values: (string | undefined)[]): number {
  return values.filter((v) => Boolean(v?.trim())).length
}
