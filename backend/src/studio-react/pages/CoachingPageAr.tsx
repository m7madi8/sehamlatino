import { StudioMarketingChrome } from '@/studio-react/components/StudioMarketingChrome'
import { StudioMarketingHtmlFragment } from '@/studio-react/components/StudioMarketingHtmlFragment'
import { COACHING_MARKETING_HTML_AR } from '@/studio-react/bodies/coaching-ar'
import { STUDIO_CHROME } from '@/studio-react/locale/chrome-copy'

export function CoachingPageAr() {
  return (
    <StudioMarketingChrome
      locale="ar"
      languageHref="en/coaching.html"
      languageLang="en"
      languageLabel="EN"
      menuLinks={STUDIO_CHROME.ar.menuLinksWithMembership}
    >
      <StudioMarketingHtmlFragment html={COACHING_MARKETING_HTML_AR} />
    </StudioMarketingChrome>
  )
}