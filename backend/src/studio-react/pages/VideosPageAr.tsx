import { StudioCtaArrow } from '@/studio-react/components/StudioIcons'
import { StudioMarketingChrome } from '@/studio-react/components/StudioMarketingChrome'

const INSTAGRAM = 'https://www.instagram.com/sehamlatin/'

export function VideosPageAr() {
  return (
    <StudioMarketingChrome
      locale="ar"
      languageHref="en/videos.html"
      languageLang="en"
      languageLabel="EN"
    >
      <main id="main-content">
        <section className="intro wrap">
          <div>
            <p className="eyebrow">عالم سهام / فيديو</p>
            <h1>
              لحظات <em>من الحركة</em>
            </h1>
            <p>اكتشفي أحدث مقاطع الرقص من الأكاديمية عبر إنستغرام</p>
          </div>
        </section>

        <section className="wrap section compact">
          <div className="video-grid">
            <a className="video-link" href={INSTAGRAM} rel="noopener noreferrer" target="_blank">
              <img alt="سهام لاتينو" loading="lazy" src="img/content/sehamlatin-1.jpg" />
              <span>
                فيديوهات قصيرة <StudioCtaArrow />
              </span>
            </a>
            <a className="video-link" href={INSTAGRAM} rel="noopener noreferrer" target="_blank">
              <img alt="سهام لاتينو" loading="lazy" src="img/course/course-hero-burgundy.png" />
              <span>
                Instagram <StudioCtaArrow />
              </span>
            </a>
          </div>
          <p className="notice">تفتح الروابط الفيديوهات على إنستغرام؛ لم تُرفق ملفات الفيديو مع المشروع</p>
        </section>
      </main>
    </StudioMarketingChrome>
  )
}