import { StudioCtaArrow } from '@/studio-react/components/StudioIcons'
import { StudioMarketingChrome } from '@/studio-react/components/StudioMarketingChrome'

export function AccessibilityPageAr() {
  return (
    <StudioMarketingChrome
      locale="ar"
      languageHref="en/accessibility.html"
      languageLang="en"
      languageLabel="EN"
    >
      <main className="inner-content" id="main-content">
        <section className="intro wrap">
          <div>
            <p className="eyebrow">سهام لاتينو / وصول للجميع</p>
            <h1>وصول للجميع</h1>
            <p>معلومات إمكانية الوصول وطرق الإبلاغ عن أي مشكلة</p>
          </div>
        </section>

        <section className="block">
          <h2>
            تجربة <em>متاحة للجميع</em>
          </h2>
          <div className="bodycopy">
            <p>
              نسعى لتقديم موقع سهل القراءة والتصفح على مختلف الأجهزة، بمحتوى منظم وروابط واضحة وتصميم
              متجاوب
            </p>
            <p>إذا واجهت مشكلة في إمكانية الوصول، تواصلي مع الأكاديمية واذكري الصفحة والمشكلة لمراجعتها</p>
          </div>
          <div className="actions">
            <a
              className="button"
              href="mailto:support@sehamlatino.co?subject=Website%20accessibility"
            >
              أبلغي عن مشكلة وصول <StudioCtaArrow />
            </a>
            <a className="button outline" href="accessibility.html">
              بيان إمكانية الوصول <StudioCtaArrow />
            </a>
          </div>
        </section>
      </main>
    </StudioMarketingChrome>
  )
}