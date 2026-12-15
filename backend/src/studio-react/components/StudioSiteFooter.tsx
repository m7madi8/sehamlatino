import type { StudioLocale } from '@/studio-react/locale/chrome-copy'
import { STUDIO_CHROME } from '@/studio-react/locale/chrome-copy'

type Props = {
  locale: StudioLocale
  footerLogoSrc: string
}

export function StudioSiteFooter({ locale, footerLogoSrc }: Props) {
  const copy = STUDIO_CHROME[locale]
  const footerLang = locale === 'ar' ? 'ar' : 'en'
  const footerDir = locale === 'ar' ? 'rtl' : 'ltr'

  return (
    <footer className="sl-footer" lang={footerLang} dir={footerDir}>
      <div className="sl-footer__silk" aria-hidden="true" />
      <div className="sl-footer__inner">
        <div className="sl-footer__main">
          <div className="sl-footer__brand">
            <img
              alt="Seham Latino — Dance, Love, Grow"
              className="sl-footer__logo"
              height={150}
              src={footerLogoSrc}
              width={243}
            />
            <h2 className="sl-footer__headline">
              {copy.footerHeadline[0]}
              <br />
              {copy.footerHeadline[1]}
            </h2>
            <a
              className="sl-footer__mail"
              href="mailto:support@sehamlatino.co"
              {...(locale === 'ar' ? { dir: 'ltr' as const } : {})}
            >
              support@sehamlatino.co
            </a>
            <div className="sl-footer__social">
              <a
                aria-label={copy.instagramAria}
                href="https://www.instagram.com/sehamlatin/"
                rel="noopener noreferrer"
                target="_blank"
              >
                <svg aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.35" viewBox="0 0 24 24">
                  <rect height="16.8" rx="5" width="16.8" x="3.6" y="3.6" />
                  <circle cx="12" cy="12" r="3.8" />
                  <circle cx="17.2" cy="6.8" fill="currentColor" r="0.85" stroke="none" />
                </svg>
              </a>
              <a aria-label={copy.emailAria} href="mailto:support@sehamlatino.co">
                <svg aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.35" viewBox="0 0 24 24">
                  <rect height="13" rx="3" width="17" x="3.5" y="5.5" />
                  <path d="m5.2 7.8 6.1 4.4c.4.3.9.3 1.3 0l6.2-4.4" />
                </svg>
              </a>
            </div>
          </div>
          <div className="sl-footer__links">
            {copy.footerColumns.map((col) => (
              <div key={col.title}>
                <h3>{col.title}</h3>
                {col.links.map((link) => (
                  <a key={link.href} href={link.href}>
                    {link.label}
                  </a>
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="sl-footer__bottom">
          <span>© 2026 Seham Latino</span>
          <div className="sl-footer__legal">
            <a href="privacy.html">{copy.footerLegal.privacy}</a>
            <a href="accessibility.html">{copy.footerLegal.accessibility}</a>
            <button type="button" className="sl-cc-open" data-seham-consent-open="">
              {copy.footerLegal.cookies}
            </button>
          </div>
          <span className="sl-footer__motto" {...(locale === 'ar' ? { dir: 'ltr' as const } : {})}>
            {copy.footerMotto}
          </span>
        </div>
      </div>
    </footer>
  )
}