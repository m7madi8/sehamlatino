import { StudioCtaArrow } from '@/studio-react/components/StudioIcons'
import { StudioMarketingChrome } from '@/studio-react/components/StudioMarketingChrome'

export function AccessibilityPageEn() {
  return (
    <StudioMarketingChrome
      locale="en"
      languageHref="../accessibility.html"
      languageLang="ar"
      languageLabel="AR"
    >
      <section className="intro wrap reveal-line">
        <div>
          <p className="eyebrow">Academy / Accessibility</p>
          <h1>
            Movement is <em>for everyone</em>
          </h1>
          <p>A clear, readable experience on different devices</p>
        </div>
      </section>

      <main className="inner-content legal-quiet" id="main-content">
        <section className="block reveal-line">
          <h2>An accessible experience</h2>
          <div className="bodycopy">
            <p>
              We aim for readable content, clear navigation, responsive layouts and keyboard-friendly
              controls. Reduced-motion preferences are supported
            </p>
            <p>
              If you experience an accessibility issue, contact the academy with the page and problem so it
              can be reviewed
            </p>
          </div>
          <div className="actions">
            <a className="btn" href="mailto:support@sehamlatino.co">
              Report an accessibility issue <StudioCtaArrow />
            </a>
            <a className="text-link" href="accessibility.html">
              Accessibility statement <StudioCtaArrow />
            </a>
          </div>
        </section>
      </main>
    </StudioMarketingChrome>
  )
}