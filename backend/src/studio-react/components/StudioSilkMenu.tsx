import type { StudioLocale } from '@/studio-react/locale/chrome-copy'
import { STUDIO_CHROME } from '@/studio-react/locale/chrome-copy'

type MenuLink = { href: string; label: string; membership?: boolean }

type Props = {
  locale: StudioLocale
  logoSrc: string
  menuLinks?: MenuLink[]
  currentMenuHref?: string
}

export function StudioSilkMenu({ locale, logoSrc, menuLinks, currentMenuHref }: Props) {
  const copy = STUDIO_CHROME[locale]
  const links = menuLinks ?? copy.menuLinks

  return (
    <dialog className="sl-menu" id="sl-menu" aria-label={copy.menuAria}>
      <div className="sl-menu__inner">
        <header className="sl-menu__header">
          <button className="sl-menu__close" type="button" aria-label={copy.menuClose}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
          <img className="sl-menu__logo" src={logoSrc} alt="Seham Latino" />
        </header>
        <nav className="sl-menu__nav" aria-label={copy.navAria}>
          {links.map((item) => (
            <a
              key={item.href}
              className={
                item.membership
                  ? 'sl-menu__link sl-menu__link--membership'
                  : 'sl-menu__link'
              }
              href={item.href}
              {...(currentMenuHref && item.href === currentMenuHref
                ? { 'aria-current': 'page' as const }
                : {})}
            >
              <span>{item.label}</span>
              <MenuLinkIcon href={item.href} membership={item.membership} />
            </a>
          ))}
        </nav>
        <div className="sl-menu__bottom">
          <a className="sl-menu__cta" href="checkout.html">
            {copy.menuCta}{' '}
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M19 19 5 5M5 15V5h10" />
            </svg>
          </a>
          <div className="sl-menu__social">
            <a
              href="https://www.instagram.com/sehamlatin/"
              aria-label={copy.instagramAria}
              rel="noopener noreferrer"
              target="_blank"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="5" />
                <circle cx="12" cy="12" r="4" />
                <path d="M17.5 6.5h.01" />
              </svg>
            </a>
            <a href="mailto:support@sehamlatino.co" aria-label={copy.emailAria}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3" y="5" width="18" height="14" rx="3" />
                <path d="m3 7 9 7 9-7" />
              </svg>
            </a>
          </div>
        </div>
      </div>
    </dialog>
  )
}

function MenuLinkIcon({ href, membership }: { href: string; membership?: boolean }) {
  if (membership) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 2 14.2 8.2 20.5 8.5 15.5 12.5 17 19 12 15.5 7 19 8.5 12.5 3.5 8.5 9.8 8.2Z" />
      </svg>
    )
  }
  if (href.includes('#home')) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="m3 10 9-7 9 7M5 9v12h14V9M9 21v-8h6v8" />
      </svg>
    )
  }
  if (href.includes('online-course')) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="m3 8 9-5 9 5-9 5-9-5Zm0 5 9 5 9-5M3 18l9 5 9-5" />
      </svg>
    )
  }
  if (href.includes('#classes')) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="5" width="18" height="16" rx="3" />
        <path d="M7 3v5M17 3v5M3 11h18" />
      </svg>
    )
  }
  if (href.includes('about')) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="7" r="4" />
        <path d="M4 21c0-9 16-9 16 0" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 21S3 15 3 9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6-9 12-9 12Z" />
    </svg>
  )
}