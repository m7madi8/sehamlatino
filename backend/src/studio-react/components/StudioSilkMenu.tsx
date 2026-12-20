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
            <a
              className="sl-menu__wa"
              href="https://wa.me/972525300096"
              aria-label={copy.whatsappAria}
              rel="noopener noreferrer"
              target="_blank"
            >
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M13.601 2.326A7.854 7.854 0 0 0 7.994 0C3.627 0 .068 3.558.064 7.926c0 1.399.366 2.76 1.057 3.965L0 16l4.204-1.102a7.93 7.93 0 0 0 3.79.965h.004c4.368 0 7.926-3.558 7.93-7.93a7.898 7.898 0 0 0-2.327-5.607zM7.994 14.521a6.573 6.573 0 0 1-3.356-.92l-.24-.144-2.494.654.666-2.433-.156-.251a6.56 6.56 0 0 1-1.007-3.505c0-3.626 2.957-6.584 6.591-6.584a6.56 6.56 0 0 1 4.66 1.931 6.56 6.56 0 0 1 1.928 4.66c-.004 3.639-2.961 6.592-6.592 6.592zm3.615-4.934c-.197-.099-1.17-.578-1.353-.646-.182-.065-.315-.099-.445.099-.133.197-.513.646-.627.775-.114.133-.232.148-.43.05-.197-.1-.836-.308-1.592-.985-.59-.525-.985-1.175-1.103-1.372-.114-.198-.011-.304.088-.403.087-.088.197-.232.296-.346.1-.114.133-.198.198-.33.065-.134.034-.248-.015-.347-.05-.099-.445-1.076-.612-1.47-.16-.389-.323-.335-.445-.34-.114-.007-.247-.007-.38-.007a.73.73 0 0 0-.529.247c-.182.198-.693.677-.693 1.654 0 .977.71 1.916.81 2.049.098.133 1.394 2.132 3.383 2.992.47.205.84.326 1.129.418.475.152.904.13 1.245.08.38-.058 1.171-.48 1.338-.943.164-.464.164-.86.114-.943-.049-.084-.182-.133-.38-.232z" />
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
  if (href.includes('classes-couples')) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="8" cy="8" r="3" />
        <circle cx="16" cy="8" r="3" />
        <path d="M4 21v-1a5 5 0 0 1 5-5h0" />
        <path d="M15 15a5 5 0 0 1 5 5v1" />
      </svg>
    )
  }
  if (href.includes('classes')) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="5" width="18" height="16" rx="3" />
        <path d="M7 3v5M17 3v5M3 11h18" />
      </svg>
    )
  }
  if (href.includes('coaching')) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 6h16v10H4z" />
        <path d="M8 20h8" />
        <path d="M12 16v4" />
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
  if (href.includes('gift')) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="8" width="18" height="13" rx="2" />
        <path d="M12 8V21" />
        <path d="M3 12h18" />
        <path d="M8 8c0-2 2-3 4-3s4 1 4 3" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 21S3 15 3 9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6-9 12-9 12Z" />
    </svg>
  )
}