import { StudioMarketingChrome } from '@/studio-react/components/StudioMarketingChrome'
import { StudioMarketingHtmlFragment } from '@/studio-react/components/StudioMarketingHtmlFragment'
import { COACHING_MARKETING_HTML_EN } from '@/studio-react/bodies/coaching-en'
import { MENU_LINKS_COACHING_EN_PATH } from '@/studio-react/locale/chrome-copy'

export function CoachingPageEn() {
  return (
    <StudioMarketingChrome
      locale="ar"
      languageHref="../coaching.html"
      languageLang="ar"
      languageLabel="AR"
      menuLinks={MENU_LINKS_COACHING_EN_PATH}
      brandImgSrc="../img/brand/seham-logo-ink.png"
      footerLogoSrc="../img/brand/seham-footer-logo-gold.png"
    >
      <StudioMarketingHtmlFragment html={COACHING_MARKETING_HTML_EN} />
    </StudioMarketingChrome>
  )
}