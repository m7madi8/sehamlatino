import { StudioCtaArrow } from '@/studio-react/components/StudioIcons'
import { StudioMarketingChrome } from '@/studio-react/components/StudioMarketingChrome'

const INSTAGRAM = 'https://www.instagram.com/sehamlatin/'

export function VideosPageEn() {
  return (
    <StudioMarketingChrome
      locale="en"
      languageHref="../videos.html"
      languageLang="ar"
      languageLabel="AR"
    >
      <main id="main-content">
        <section className="intro wrap reveal-line">
          <p className="eyebrow">Seham’s world / Film</p>
          <h1>
            Moments in <em>motion</em>
          </h1>
          <p>Discover the academy’s latest short dance films on Instagram</p>
        </section>

        <section className="wrap section compact">
          <div className="video-grid reveal-media">
            <a className="video-link" href={INSTAGRAM} rel="noopener noreferrer" target="_blank">
              <img
                alt="Seham Latino in a dance pose"
                loading="lazy"
                src="../img/content/sehamlatin-1.jpg"
              />
              <span>
                Short films <StudioCtaArrow />
              </span>
            </a>
            <a className="video-link" href={INSTAGRAM} rel="noopener noreferrer" target="_blank">
              <img
                alt="Seham Latino in the studio"
                loading="lazy"
                src="../img/course/course-hero-burgundy.png"
              />
              <span>
                Instagram <StudioCtaArrow />
              </span>
            </a>
          </div>
          <p className="notice">Videos open on Instagram. Video files were not included with the project</p>
        </section>
      </main>
    </StudioMarketingChrome>
  )
}