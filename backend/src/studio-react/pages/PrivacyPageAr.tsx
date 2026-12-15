import { StudioCtaArrow } from '@/studio-react/components/StudioIcons'
import { StudioMarketingChrome } from '@/studio-react/components/StudioMarketingChrome'

export function PrivacyPageAr() {
  return (
    <StudioMarketingChrome locale="ar" languageHref="en/privacy.html" languageLang="en" languageLabel="EN">
        <main className="inner-content" id="main-content">
          <section className="intro wrap">
            <div>
              <p className="eyebrow">سهام لاتينو / سياسة الخصوصية</p>
              <h1>سياسة الخصوصية</h1>
              <p>معلومات الخصوصية لموقع سهام لاتينو</p>
            </div>
          </section>

          <section className="block">
            <h2>
              سياسة <em>ومعلوماتك</em>
            </h2>
            <div className="bodycopy">
              <p>
                نحترم خصوصيتك. تُستخدم بيانات التواصل التي ترسلينها عبر الموقع للرد على استفساراتك فقط، ولا
                تُباع لأطراف ثالثة
              </p>
              <p>
                الكوكيز الضرورية تشغّل تسجيل الدخول عبر Google، وأمان الجلسة، وإتمام الشراء، وتشغيل دروس
                الفيديو. لا نستخدم حالياً أدوات تحليل أو إعلانات من أطراف ثالثة. يمكنكِ إدارة التفضيلات غير
                الضرورية من رابط «ملفات الارتباط» في أسفل كل صفحة.
              </p>
              <p>للاطلاع على تفاصيل معالجة البيانات أو لطلب حذف معلوماتك، تواصلي معنا</p>
              <p>
                للتواصل: <a href="mailto:support@sehamlatino.co">support@sehamlatino.co</a>
              </p>
            </div>
            <div className="actions">
              <a className="button" href="contact.html">
                تواصلي معنا <StudioCtaArrow />
              </a>
            </div>
          </section>
        </main>
    </StudioMarketingChrome>
  )
}