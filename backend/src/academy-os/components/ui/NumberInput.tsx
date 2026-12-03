'use client'

import React from 'react'

const EASTERN_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g

/** Maps Arabic-Indic and Persian digits typed on an Arabic keyboard to ASCII digits. */
export function toLatinDigits(value: string): string {
  return value.replace(EASTERN_DIGITS, (d) => {
    const code = d.charCodeAt(0)
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660)
  })
}

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'inputMode'> & {
  value: number | null | undefined
  onValueChange: (value: number | null) => void
}

/**
 * Whole-number input. A native `type="number"` field renders digits in the browser's locale
 * (Arabic-Indic on Arabic systems) regardless of `lang`, so this keeps a text field with a
 * numeric keypad and stores ASCII digits only.
 */
export function NumberInput({ value, onValueChange, className, ...rest }: Props) {
  return (
    <input
      {...rest}
      type="text"
      inputMode="numeric"
      dir="ltr"
      autoComplete="off"
      className={`os-input os-num${className ? ` ${className}` : ''}`}
      value={value ?? ''}
      onChange={(e) => {
        const digits = toLatinDigits(e.target.value).replace(/\D/g, '')
        onValueChange(digits === '' ? null : Number(digits))
      }}
    />
  )
}
