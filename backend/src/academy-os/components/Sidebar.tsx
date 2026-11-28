import Link from 'next/link'

import { academyNav } from '@/academy-os/config/navigation'
import { dir, t, type OsLocale } from '@/academy-os/i18n/messages'

type Props = {
  locale: OsLocale
  activePath: string
}

export function Sidebar({ locale, activePath }: Props) {
  const sections = academyNav(locale)
  const textDir = dir(locale)

  return (
    <aside className="aos-sidebar" id="aos-sidebar" dir={textDir}>
      <div className="aos-brand">
        <strong>{t(locale, 'brand')}</strong>
        <span>{t(locale, 'product')}</span>
      </div>
      <nav className="aos-nav" aria-label={t(locale, 'product')}>
        {sections.map((section) => (
          <div key={section.sectionKey}>
            <p className="aos-nav-section">{t(locale, section.sectionKey)}</p>
            {section.items.map((item) => {
              const active = item.href === '/os' ? activePath === '/os' : activePath.startsWith(item.href)
              return (
                <Link key={item.href} href={item.href} className={active ? 'is-active' : undefined} prefetch>
                  {t(locale, item.labelKey)}
                </Link>
              )
            })}
          </div>
        ))}
        <p className="aos-nav-section">{locale === 'ar' ? 'متقدم' : 'Advanced'}</p>
        <Link href="/admin" className="aos-btn aos-btn--ghost aos-btn--sm" style={{ marginInlineStart: '0.35rem' }}>
          {locale === 'ar' ? 'إدارة تقنية (Payload)' : 'Technical admin (Payload)'}
        </Link>
      </nav>
    </aside>
  )
}