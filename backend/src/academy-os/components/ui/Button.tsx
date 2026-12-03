import { LoaderCircle } from 'lucide-react'
import Link from 'next/link'
import React from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger' | 'danger-solid'
export type ButtonSize = 'md' | 'sm'

export function buttonClass({
  variant = 'primary',
  size = 'md',
  block,
}: { variant?: ButtonVariant; size?: ButtonSize; block?: boolean } = {}): string {
  return [
    'os-btn',
    variant !== 'primary' ? `os-btn--${variant}` : '',
    size === 'sm' ? 'os-btn--sm' : '',
    block ? 'os-btn--block' : '',
  ]
    .filter(Boolean)
    .join(' ')
}

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: ButtonSize
  block?: boolean
  loading?: boolean
}

export function Button({ variant, size, block, loading, disabled, className, children, type, ...rest }: ButtonProps) {
  return (
    <button
      type={type ?? 'button'}
      className={`${buttonClass({ variant, size, block })}${className ? ` ${className}` : ''}`}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <LoaderCircle className="os-btn__spinner" size={16} aria-hidden /> : null}
      {children}
    </button>
  )
}

type ButtonLinkProps = React.ComponentProps<typeof Link> & {
  variant?: ButtonVariant
  size?: ButtonSize
  block?: boolean
}

export function ButtonLink({ variant, size, block, className, ...rest }: ButtonLinkProps) {
  return <Link className={`${buttonClass({ variant, size, block })}${className ? ` ${className}` : ''}`} {...rest} />
}
