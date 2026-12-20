import { StudioCtaArrow } from '@/studio-react/components/StudioIcons'
import { StudioMarketingChrome } from '@/studio-react/components/StudioMarketingChrome'

export function PrivacyPageEn() {
  return (
    <StudioMarketingChrome locale="en" languageHref="../privacy.html" languageLang="ar" languageLabel="AR">
        <section className="intro wrap reveal-line">
          <div>
            <p className="eyebrow">Academy / Privacy</p>
            <h1>
              Your information <em>matters</em>
            </h1>
            <p>Privacy information for Seham Latino</p>
          </div>
        </section>

        <main className="inner-content legal-quiet" id="main-content">
          <section className="block reveal-line">
            <h2>Privacy and your information</h2>
            <div className="bodycopy">
              <p>
                We respect your privacy. Contact details you send through this website are used only to reply to
                your enquiry and are not sold to third parties
              </p>
              <p>
                Essential cookies keep Google sign-in, session security, checkout, and lesson video working. We do
                not currently run third-party analytics or advertising pixels. You can review optional preferences
                any time from Cookie settings in the footer.
              </p>
              <p>For questions about data handling or to request deletion of your information, contact us</p>
            </div>
            <a className="btn" href="mailto:support@sehamlatino.co">
              Contact us <StudioCtaArrow />
            </a>
            <p className="fine">
              Contact: <a href="mailto:support@sehamlatino.co">support@sehamlatino.co</a>
            </p>
          </section>
        </main>
    </StudioMarketingChrome>
  )
}