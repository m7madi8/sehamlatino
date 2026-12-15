import type { ReactNode } from 'react'

import type { StudioLocale } from '@/studio-react/locale/chrome-copy'
import { STUDIO_CHROME } from '@/studio-react/locale/chrome-copy'
import { StudioSiteFooter } from '@/studio-react/components/StudioSiteFooter'
import { StudioSiteHeader } from '@/studio-react/components/StudioSiteHeader'
import { StudioSilkMenu } from '@/studio-react/components/StudioSilkMenu'

type MenuLink = { href: string; label: string; membership?: boolean }

type Props = {
  locale: StudioLocale
  languageHref: string
  languageLang: string
  languageLabel: string
  children: ReactNode
  menuLinks?: MenuLink[]
  currentMenuHref?: string
  brandImgSrc?: string
  footerLogoSrc?: string
}

export function StudioMarketingChrome({
  locale,
  languageHref,
  languageLang,
  languageLabel,
  children,
  menuLinks,
  currentMenuHref,
  brandImgSrc,
  footerLogoSrc,
}: Props) {
  const copy = STUDIO_CHROME[locale]
  const brandImg =
    brandImgSrc ?? (locale === 'ar' ? 'img/brand/seham-logo-ink.png' : '../img/brand/seham-logo-ink.png')
  const menuLogo = brandImg
  const footerLogo =
    footerLogoSrc ??
    (locale === 'ar' ? 'img/brand/seham-footer-logo-gold.png' : '../img/brand/seham-footer-logo-gold.png')

  return (
    <>
      <a className="skip" href="#main-content">
        {copy.skip}
      </a>
      <div className="read-progress" aria-hidden="true" />
      <StudioSiteHeader
        locale={locale}
        brandImgSrc={brandImg}
        languageHref={languageHref}
        languageLang={languageLang}
        languageLabel={languageLabel}
      />
      <StudioSilkMenu
        locale={locale}
        logoSrc={menuLogo}
        menuLinks={menuLinks}
        currentMenuHref={currentMenuHref}
      />
      {children}
      <StudioSiteFooter locale={locale} footerLogoSrc={footerLogo} />
    </>
  )
}