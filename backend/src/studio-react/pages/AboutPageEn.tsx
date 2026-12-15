import { StudioMarketingChrome } from '@/studio-react/components/StudioMarketingChrome'
import { StudioMarketingHtmlFragment } from '@/studio-react/components/StudioMarketingHtmlFragment'
import { ABOUT_MARKETING_HTML_EN } from '@/studio-react/bodies/about-en'
import { STUDIO_CHROME } from '@/studio-react/locale/chrome-copy'

export function AboutPageEn() {
  return (
    <StudioMarketingChrome
      locale="en"
      languageHref="../about.html"
      languageLang="ar"
      languageLabel="AR"
      menuLinks={STUDIO_CHROME.en.menuLinksWithMembership}
      currentMenuHref="about.html"
    >
      <StudioMarketingHtmlFragment html={ABOUT_MARKETING_HTML_EN} />
    </StudioMarketingChrome>
  )
}