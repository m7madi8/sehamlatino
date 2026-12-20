import { PrivacyPolicyArBody } from '@/studio-react/components/PrivacyPolicyArBody'
import { StudioMarketingChrome } from '@/studio-react/components/StudioMarketingChrome'

export function PrivacyPageAr() {
  return (
    <StudioMarketingChrome locale="ar" languageHref="en/privacy.html" languageLang="en" languageLabel="EN">
      <main className="inner-content privacy-page" id="main-content">
        <section className="intro wrap privacy-hero">
          <div>
            <p className="eyebrow">سهام لاتينو / سياسة الخصوصية</p>
            <h1>سياسة الخصوصيّة</h1>
          </div>
        </section>

        <section className="block legal-quiet privacy-document">
          <PrivacyPolicyArBody />
        </section>
      </main>
    </StudioMarketingChrome>
  )
}