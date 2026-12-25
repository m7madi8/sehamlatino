import { Eye } from 'lucide-react'
import Link from 'next/link'

import { buttonClass } from '@/academy-os/components/ui/Button'
import { t, type OsLocale } from '@/academy-os/i18n/messages'

type Props = {
  href: string
  locale: OsLocale
  className?: string
}

export function ViewDetailsLink({ href, locale, className }: Props) {
  const label = t(locale, 'viewDetails')
  return (
    <Link
      href={href}
      className={`${buttonClass({ variant: 'secondary', size: 'sm' })} os-table-row-actions__details${className ? ` ${className}` : ''}`}
      title={label}
      aria-label={label}
    >
      <Eye size={15} strokeWidth={2} aria-hidden className="os-flip-rtl" />
      <span>{label}</span>
    </Link>
  )
}