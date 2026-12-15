import { StudioMarketingChrome } from '@/studio-react/components/StudioMarketingChrome'
import { StudioMarketingHtmlFragment } from '@/studio-react/components/StudioMarketingHtmlFragment'
import { CLASSES_MARKETING_HTML_EN } from '@/studio-react/bodies/classes-en'

export function ClassesPageEn() {
  return (
    <StudioMarketingChrome
      locale="en"
      languageHref="../classes.html"
      languageLang="ar"
      languageLabel="AR"
    >
      <StudioMarketingHtmlFragment html={CLASSES_MARKETING_HTML_EN} />
    </StudioMarketingChrome>
  )
}