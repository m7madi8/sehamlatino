import React from 'react'

type ControlProps = {
  id?: string
  'aria-describedby'?: string
  'aria-invalid'?: boolean | 'true' | 'false'
}

type Props = {
  id: string
  label: React.ReactNode
  hint?: React.ReactNode
  error?: React.ReactNode
  optionalLabel?: string
  className?: string
  /** A single input, select or textarea; it receives id and aria wiring. */
  children: React.ReactElement<ControlProps>
}

export function Field({ id, label, hint, error, optionalLabel, className, children }: Props) {
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [children.props['aria-describedby'], hintId, errorId].filter(Boolean).join(' ') || undefined

  return (
    <div className={`os-field${className ? ` ${className}` : ''}`}>
      <label className="os-field__label" htmlFor={id}>
        {label}
        {optionalLabel ? <span className="os-field__optional"> ({optionalLabel})</span> : null}
      </label>
      {React.cloneElement(children, {
        id,
        'aria-describedby': describedBy,
        'aria-invalid': error ? true : children.props['aria-invalid'],
      })}
      {hint ? (
        <p className="os-field__hint" id={hintId}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="os-field__error" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  )
}
