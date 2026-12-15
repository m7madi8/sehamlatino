import { StudioMarketingChrome } from '@/studio-react/components/StudioMarketingChrome'
import { StudioMarketingHtmlFragment } from '@/studio-react/components/StudioMarketingHtmlFragment'
import { CLASSES_MARKETING_HTML_AR } from '@/studio-react/bodies/classes-ar'

export function ClassesPageAr() {
  return (
    <StudioMarketingChrome
      locale="ar"
      languageHref="en/classes.html"
      languageLang="en"
      languageLabel="EN"
    >
      <StudioMarketingHtmlFragment html={CLASSES_MARKETING_HTML_AR} />
    </StudioMarketingChrome>
  )
}