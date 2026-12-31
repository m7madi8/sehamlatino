import { t, type OsLocale } from '@/academy-os/i18n/messages'
import { whatsAppChatUrl } from '@/lib/whatsapp-phone'

export function hasWhatsAppPhone(e164?: string | null): boolean {
  const digits = String(e164 ?? '').replace(/\D/g, '')
  return digits.length >= 8 && digits.length <= 15
}

type Props = {
  locale: OsLocale
  e164?: string | null
  layout?: 'detail' | 'table' | 'button'
}

/** Applicant WhatsApp: show E.164 and open wa.me chat when a valid number is stored. */
export function WhatsAppContact({ locale, e164, layout = 'detail' }: Props) {
  const phone = e164?.trim()
  if (!phone || !hasWhatsAppPhone(phone)) {
    return <span className="os-muted">{t(locale, 'notSet')}</span>
  }

  const href = whatsAppChatUrl(phone)
  const label = t(locale, 'plrOpenWhatsApp')

  if (layout === 'button') {
    return (
      <a
        href={href}
        className="os-btn os-btn--secondary os-btn--sm os-ltr"
        target="_blank"
        rel="noopener noreferrer"
      >
        {label}
      </a>
    )
  }

  if (layout === 'table') {
    return (
      <span className="os-stack" style={{ gap: 4 }}>
        <span className="os-ltr">{phone}</span>
        <a
          href={href}
          className="os-btn os-btn--secondary os-btn--sm os-ltr"
          target="_blank"
          rel="noopener noreferrer"
        >
          {label}
        </a>
      </span>
    )
  }

  return (
    <span className="os-cluster" style={{ gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
      <a
        href={href}
        className="os-btn os-btn--secondary os-btn--sm os-ltr"
        target="_blank"
        rel="noopener noreferrer"
      >
        {label}
      </a>
      <span className="os-table__sub os-ltr">{phone}</span>
    </span>
  )
}