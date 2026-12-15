import { StudioMarketingChrome } from '@/studio-react/components/StudioMarketingChrome'
import { StudioMarketingHtmlFragment } from '@/studio-react/components/StudioMarketingHtmlFragment'
import { ABOUT_MARKETING_HTML_AR } from '@/studio-react/bodies/about-ar'
import { STUDIO_CHROME } from '@/studio-react/locale/chrome-copy'

export function AboutPageAr() {
  return (
    <StudioMarketingChrome
      locale="ar"
      languageHref="en/about.html"
      languageLang="en"
      languageLabel="EN"
      menuLinks={STUDIO_CHROME.ar.menuLinksWithMembership}
      currentMenuHref="about.html"
    >
      <StudioMarketingHtmlFragment html={ABOUT_MARKETING_HTML_AR} />
    </StudioMarketingChrome>
  )
}