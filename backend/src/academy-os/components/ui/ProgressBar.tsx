import React from 'react'

type Props = {
  /** 0–100; null renders the text fallback without a bar. */
  value: number | null
  label: string
  valueText?: string
}

export function ProgressBar({ value, label, valueText }: Props) {
  if (value === null || !Number.isFinite(value)) {
    return <span className="os-muted">{valueText ?? '—'}</span>
  }
  const pct = Math.max(0, Math.min(100, Math.round(value)))
  return (
    <div className="os-progress">
      <div
        className="os-progress__track"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={valueText ?? `${pct}%`}
      >
        <div className="os-progress__fill" style={{ width: `${pct}%` }} />
      </div>
      <span className="os-progress__value" aria-hidden>
        {pct}%
      </span>
    </div>
  )
}
