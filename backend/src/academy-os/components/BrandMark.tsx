import Image from 'next/image'

import { t, type OsLocale } from '@/academy-os/i18n/messages'

type Props = {
  locale: OsLocale
  variant?: 'sidebar' | 'login'
}

export function BrandMark({ locale, variant = 'sidebar' }: Props) {
  const logoSrc = variant === 'sidebar' ? '/brand/seham-logo-champagne.png' : '/brand/seham-logo-ink.png'
  const logoW = variant === 'sidebar' ? 120 : 160

  return (
    <div className={`aos-brand aos-brand--${variant}`}>
      <Image
        src={logoSrc}
        alt="Seham Latino Academy"
        width={logoW}
        height={40}
        priority={variant === 'login'}
        style={{ height: 'auto', width: 'auto', maxWidth: `${logoW}px`, maxHeight: '48px' }}
      />
      <div className="aos-brand__text">
        <strong>{t(locale, 'productShort')}</strong>
        <span>{t(locale, 'productName')}</span>
        <small dir={locale === 'ar' ? 'rtl' : 'ltr'}>{t(locale, 'productNameAr')}</small>
      </div>
    </div>
  )
}