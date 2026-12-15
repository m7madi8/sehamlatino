import type { StudioLocale } from '@/studio-react/locale/chrome-copy'
import { STUDIO_CHROME } from '@/studio-react/locale/chrome-copy'
import { StudioCtaArrow, StudioLibIco, StudioMenuTriggerIco } from '@/studio-react/components/StudioIcons'

type Props = {
  locale: StudioLocale
  brandImgSrc: string
  languageHref: string
  languageLang: string
  languageLabel: string
}

export function StudioSiteHeader({
  locale,
  brandImgSrc,
  languageHref,
  languageLang,
  languageLabel,
}: Props) {
  const copy = STUDIO_CHROME[locale]

  return (
    <header className="site-header">
      <a aria-label={copy.brandAria} className="brand" href="index.html">
        <img alt="Seham Latino" src={brandImgSrc} />
      </a>
      <div className="head-actions">
        <a className="language" href={languageHref} lang={languageLang}>
          {languageLabel}
        </a>
        <a className="lib-btn" href="library.html">
          <span>{copy.library}</span>
          <StudioLibIco />
        </a>
        <a className="head-cta" href="courses.html">
          <span>{copy.registerCta}</span>
          <StudioCtaArrow />
        </a>
        <button
          aria-controls="sl-menu"
          aria-expanded="false"
          aria-label={copy.menuOpen}
          className="menu-trigger"
          type="button"
        >
          <StudioMenuTriggerIco />
        </button>
      </div>
    </header>
  )
}