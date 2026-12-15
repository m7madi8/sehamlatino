import { SITE_ORIGIN, ORG_ID, PERSON_ID, WEBSITE_ID, absolute } from './site.mjs'

/**
 * Public indexable pages (Arabic at repo root, English under en/).
 * Paths are URL paths on SITE_ORIGIN.
 */
export const PUBLIC_PAGES = [
  {
    id: 'home',
    arFile: 'index.html',
    enFile: 'en/index.html',
    path: '/',
    enPath: '/en/',
    sitemapPriority: '1.0',
    ar: {
      title: 'سهام لاتينو | تعلّمي الباتشاتا والرقص اللاتيني أونلاين',
      description:
        'أكاديمية سهام لاتينو للنساء: كورس باتشاتا ليدي ستايل أونلاين، حصص في حيفا، دروس خاصة وتدريب يجمع الحركة بالثقة والتعبير عن الذات.',
      ogTitle: 'سهام لاتينو | اكتشفي إيقاعك الخاص',
      ogDescription:
        'مساحتك لتعلّم الباتشاتا والرقص اللاتيني، واكتشاف الثقة والأنوثة وحرية التعبير من خلال الحركة.',
      ogImage: '/img/seo/home-hero-ar.jpg',
      ogImageType: 'image/jpeg',
      ogLocale: 'ar_AR',
      twitterDescription: 'تجربة تتجاوز الرقص، نحو الثقة والأنوثة وحرية التعبير.',
      schema: 'home',
    },
    en: {
      title: 'Seham Latino | Online Bachata & Latin Dance for Women',
      description:
        'Seham Latino is a women’s dance academy: online Bachata Lady Style, in-person classes in Haifa, private lessons, and coaching through movement and self-expression.',
      ogTitle: 'Seham Latino | Discover Your Own Rhythm',
      ogDescription:
        'A space to explore Bachata and Latin dance, embrace femininity, and express yourself through movement.',
      ogImage: '/img/seo/home-hero-en.webp',
      ogImageType: 'image/webp',
      ogLocale: 'en_US',
      twitterDescription: 'More than dance — confidence, femininity, and freedom in movement.',
      schema: 'home',
    },
  },
  {
    id: 'about',
    arFile: 'about.html',
    enFile: 'en/about.html',
    path: '/about.html',
    enPath: '/en/about.html',
    sitemapPriority: '0.8',
    ar: {
      title: 'قصتي | سهام عطاالله — سهام لاتينو',
      description:
        'قصة سهام عطاالله من البدايات وحتى تأسيس سهام لاتينو: رحلة في الباتشاتا والرقص اللاتيني والتعبير عن الأنوثة والجسد.',
      ogTitle: 'قصتي — سهام لاتينو',
      ogDescription: 'كيف أصبح الرقص مساحة للثقة والحرية في رحلة سهام عطاالله.',
      ogImage: '/img/story-editorial/silk-cover-1920.jpg',
      ogImageType: 'image/jpeg',
      ogLocale: 'ar_AR',
      schema: 'about',
      breadcrumb: { ar: 'قصتي', en: 'My story' },
    },
    en: {
      title: 'My Story | Seham Atallah — Seham Latino',
      description:
        'Seham Atallah’s story — from first steps in dance to founding Seham Latino: Bachata, Latin dance, and reclaiming confidence through movement.',
      ogTitle: 'My Story — Seham Latino',
      ogDescription: 'How dance became a path to confidence and self-expression for Seham Atallah.',
      ogImage: '/img/story-editorial/silk-cover-1920.jpg',
      ogImageType: 'image/jpeg',
      ogLocale: 'en_US',
      schema: 'about',
      breadcrumb: { ar: 'قصتي', en: 'My story' },
    },
  },
  {
    id: 'online-course',
    arFile: 'online-course.html',
    enFile: 'en/online-course.html',
    path: '/online-course.html',
    enPath: '/en/online-course.html',
    sitemapPriority: '0.9',
    ar: {
      title: 'باتشاتا ليدي ستايل أونلاين | دورة للمبتدئات — سهام لاتينو',
      description:
        'دورة باتشاتا ليدي ستايل أونلاين للمبتدئات: 10 دروس، بدون شريك، وصول لمدة 12 شهراً. تعلّمي من البيت مع سهام عطاالله.',
      ogTitle: 'باتشاتا ليدي ستايل — الدورة الأونلاين',
      ogDescription: 'رحلتك مع الباتشاتا تبدأ من جسمك — 10 دروس أونلاين للمبتدئات.',
      ogImage: '/img/course/course-hero-burgundy.png',
      ogImageType: 'image/png',
      ogLocale: 'ar_AR',
      schema: 'course',
      breadcrumb: { ar: 'دورة الباتشاتا', en: 'Bachata course' },
    },
    en: {
      title: 'Bachata Lady Style Online | Beginner Course — Seham Latino',
      description:
        'Online Bachata Lady Style for beginners: 10 lessons, no partner needed, 12 months of access. Learn from home with Seham Atallah.',
      ogTitle: 'Bachata Lady Style — Online Course',
      ogDescription: 'Your Bachata journey starts with your body — 10 online lessons for beginners.',
      ogImage: '/img/course/course-hero-burgundy.png',
      ogImageType: 'image/png',
      ogLocale: 'en_US',
      schema: 'course',
      breadcrumb: { ar: 'دورة الباتشاتا', en: 'Bachata course' },
    },
  },
  {
    id: 'courses',
    arFile: 'courses.html',
    enFile: 'en/courses.html',
    path: '/courses.html',
    enPath: '/en/courses.html',
    sitemapPriority: '0.85',
    ar: {
      title: 'الكورسات والبرامج | سهام لاتينو',
      description:
        'اكتشفي كورسات وبرامج سهام لاتينو: باتشاتا ليدي ستايل أونلاين وبرامج قادمة في الرقص اللاتيني للنساء.',
      ogTitle: 'الكورسات — سهام لاتينو',
      ogDescription: 'برامج أونلاين وحضورية لتعلّم الباتشاتا والرقص اللاتيني على إيقاعك.',
      ogImage: '/img/seo/home-hero-ar.jpg',
      ogImageType: 'image/jpeg',
      ogLocale: 'ar_AR',
      schema: 'webpage',
      breadcrumb: { ar: 'الكورسات', en: 'Courses' },
    },
    en: {
      title: 'Courses & Programs | Seham Latino',
      description:
        'Explore Seham Latino programs: online Bachata Lady Style and upcoming Latin dance journeys for women.',
      ogTitle: 'Courses — Seham Latino',
      ogDescription: 'Online and in-person paths to learn Bachata and Latin dance at your rhythm.',
      ogImage: '/img/seo/home-hero-en.webp',
      ogImageType: 'image/webp',
      ogLocale: 'en_US',
      schema: 'webpage',
      breadcrumb: { ar: 'الكورسات', en: 'Courses' },
    },
  },
  {
    id: 'classes',
    arFile: 'classes.html',
    enFile: 'en/classes.html',
    path: '/classes.html',
    enPath: '/en/classes.html',
    sitemapPriority: '0.8',
    ar: {
      title: 'حصص الرقص في حيفا | سهام لاتينو',
      description:
        'حصص باتشاتا ورقص لاتيني للنساء في حيفا مع سهام لاتينو — طاقة جماعية، تقدم حقيقي، وأجواء دافئة في الاستوديو.',
      ogTitle: 'حصص حيفا — سهام لاتينو',
      ogDescription: 'انضمي إلى حصص الرقص اللاتيني والباتشاتا في حيفا.',
      ogImage: '/img/in-person/studio.webp',
      ogImageType: 'image/webp',
      ogLocale: 'ar_AR',
      schema: 'webpage',
      breadcrumb: { ar: 'حصص حيفا', en: 'Haifa classes' },
    },
    en: {
      title: 'Dance Classes in Haifa | Seham Latino',
      description:
        'Bachata and Latin dance classes for women in Haifa with Seham Latino — community energy, real progress, and a warm studio atmosphere.',
      ogTitle: 'Haifa Classes — Seham Latino',
      ogDescription: 'Join Latin and Bachata classes for women in Haifa.',
      ogImage: '/img/in-person/studio.webp',
      ogImageType: 'image/webp',
      ogLocale: 'en_US',
      schema: 'webpage',
      breadcrumb: { ar: 'حصص حيفا', en: 'Haifa classes' },
    },
  },
  {
    id: 'coaching',
    arFile: 'coaching.html',
    enFile: 'en/coaching.html',
    path: '/coaching.html',
    enPath: '/en/coaching.html',
    sitemapPriority: '0.8',
    ar: {
      title: 'دروس رقص خاصة | سهام لاتينو',
      description:
        'دروس باتشاتا ورقص لاتيني خاصة مع سهام عطاالله — تركيز على أهدافك، وتيرتك، وتطوير أسلوبك الشخصي.',
      ogTitle: 'دروس خاصة — سهام لاتينو',
      ogDescription: 'جلسات خاصة للباتشاتا والرقص اللاتيني مصممة لاحتياجك.',
      ogImage: '/img/seo/home-hero-ar.jpg',
      ogImageType: 'image/jpeg',
      ogLocale: 'ar_AR',
      schema: 'webpage',
      breadcrumb: { ar: 'دروس خاصة', en: 'Private lessons' },
    },
    en: {
      title: 'Private Dance Lessons | Seham Latino',
      description:
        'Private Bachata and Latin dance lessons with Seham Atallah — your goals, your pace, and your personal style.',
      ogTitle: 'Private Lessons — Seham Latino',
      ogDescription: 'One-to-one Bachata and Latin dance sessions built around you.',
      ogImage: '/img/seo/home-hero-en.webp',
      ogImageType: 'image/webp',
      ogLocale: 'en_US',
      schema: 'webpage',
      breadcrumb: { ar: 'دروس خاصة', en: 'Private lessons' },
    },
  },
  {
    id: 'self-training',
    arFile: 'self-training.html',
    enFile: 'en/self-training.html',
    path: '/self-training.html',
    enPath: '/en/self-training.html',
    sitemapPriority: '0.7',
    ar: {
      title: 'التنمية الذاتية | سهام لاتينو',
      description:
        'جلسات تنمية ذاتية مع سهام عطاالله تجمع بين الحركة والوعي الذاتي — مساحة للاستماع والنمو خارج صالة الرقص.',
      ogTitle: 'التنمية الذاتية — سهام لاتينو',
      ogDescription: 'تدريب يجمع الحركة بالثقة والوضوح في الحياة اليومية.',
      ogImage: '/img/seo/home-hero-ar.jpg',
      ogImageType: 'image/jpeg',
      ogLocale: 'ar_AR',
      schema: 'webpage',
      breadcrumb: { ar: 'التنمية الذاتية', en: 'Self development' },
    },
    en: {
      title: 'Self Development Through Movement | Seham Latino',
      description:
        'Self-development sessions with Seham Atallah that weave movement and self-awareness — clarity and growth beyond the dance floor.',
      ogTitle: 'Self Development — Seham Latino',
      ogDescription: 'Coaching that connects movement with confidence and everyday clarity.',
      ogImage: '/img/seo/home-hero-en.webp',
      ogImageType: 'image/webp',
      ogLocale: 'en_US',
      schema: 'webpage',
      breadcrumb: { ar: 'التنمية الذاتية', en: 'Self development' },
    },
  },
  {
    id: 'faq',
    arFile: 'faq.html',
    enFile: 'en/faq.html',
    path: '/faq.html',
    enPath: '/en/faq.html',
    sitemapPriority: '0.6',
    ar: {
      title: 'الأسئلة الشائعة | كورس الباتشاتا — سهام لاتينو',
      description:
        'إجابات عن كورس باتشاتا ليدي ستايل أونلاين: المبتدئات، التسجيل، مدة الوصول، والدروس المسجّلة.',
      ogTitle: 'أسئلة شائعة — سهام لاتينو',
      ogDescription: 'كل ما تحتاجين معرفته قبل أن تبدئي رحلتك مع الباتشاتا.',
      ogImage: '/img/seo/home-hero-ar.jpg',
      ogImageType: 'image/jpeg',
      ogLocale: 'ar_AR',
      schema: 'faq',
      breadcrumb: { ar: 'الأسئلة الشائعة', en: 'FAQ' },
    },
    en: {
      title: 'FAQ | Online Bachata Lady Style — Seham Latino',
      description:
        'Answers about the online Bachata Lady Style course: beginners, access length, recorded lessons, and how enrollment works.',
      ogTitle: 'FAQ — Seham Latino',
      ogDescription: 'What to know before you begin your Bachata journey.',
      ogImage: '/img/seo/home-hero-en.webp',
      ogImageType: 'image/webp',
      ogLocale: 'en_US',
      schema: 'faq',
      breadcrumb: { ar: 'الأسئلة الشائعة', en: 'FAQ' },
    },
  },
  {
    id: 'contact',
    arFile: 'contact.html',
    enFile: 'en/contact.html',
    path: '/contact.html',
    enPath: '/en/contact.html',
    sitemapPriority: '0.5',
    ar: {
      title: 'تواصلي معنا | سهام لاتينو',
      description:
        'تواصلي مع سهام لاتينو للاستفسار عن الكورسات الأونلاين، الحصص في حيفا، الدروس الخاصة، أو حجز مناسبات.',
      ogTitle: 'تواصل — سهام لاتينو',
      ogDescription: 'نسعد بالإجابة عن أسئلتك حول البرامج والحصص.',
      ogImage: '/img/seo/home-hero-ar.jpg',
      ogImageType: 'image/jpeg',
      ogLocale: 'ar_AR',
      schema: 'webpage',
      breadcrumb: { ar: 'تواصل', en: 'Contact' },
    },
    en: {
      title: 'Contact | Seham Latino',
      description:
        'Contact Seham Latino about online courses, Haifa classes, private lessons, or choreography bookings.',
      ogTitle: 'Contact — Seham Latino',
      ogDescription: 'We are happy to answer your questions about programs and classes.',
      ogImage: '/img/seo/home-hero-en.webp',
      ogImageType: 'image/webp',
      ogLocale: 'en_US',
      schema: 'webpage',
      breadcrumb: { ar: 'تواصل', en: 'Contact' },
    },
  },
  {
    id: 'videos',
    arFile: 'videos.html',
    enFile: 'en/videos.html',
    path: '/videos.html',
    enPath: '/en/videos.html',
    sitemapPriority: '0.6',
    ar: {
      title: 'فيديوهات وعروض رقص | سهام لاتينو',
      description:
        'شاهدي عينات من أعمال سهام لاتينو: عروض باتشاتا ورقص لاتيني وتعبير حركي من الاستوديو.',
      ogTitle: 'فيديوهات — سهام لاتينو',
      ogDescription: 'لقطات من الرقص والعروض مع سهام عطاالله.',
      ogImage: '/img/seo/home-hero-ar.jpg',
      ogImageType: 'image/jpeg',
      ogLocale: 'ar_AR',
      schema: 'webpage',
      breadcrumb: { ar: 'فيديوهات', en: 'Videos' },
    },
    en: {
      title: 'Dance Videos & Performances | Seham Latino',
      description:
        'Watch samples of Seham Latino work: Bachata, Latin dance performances, and movement from the studio.',
      ogTitle: 'Videos — Seham Latino',
      ogDescription: 'Performance and dance clips with Seham Atallah.',
      ogImage: '/img/seo/home-hero-en.webp',
      ogImageType: 'image/webp',
      ogLocale: 'en_US',
      schema: 'webpage',
      breadcrumb: { ar: 'فيديوهات', en: 'Videos' },
    },
  },
  {
    id: 'privacy',
    arFile: 'privacy.html',
    enFile: 'en/privacy.html',
    path: '/privacy.html',
    enPath: '/en/privacy.html',
    sitemapPriority: '0.3',
    ar: {
      title: 'سياسة الخصوصية | سهام لاتينو',
      description: 'سياسة الخصوصية لموقع وأكاديمية سهام لاتينو — كيف نتعامل مع بياناتك وبريدك.',
      ogTitle: 'سياسة الخصوصية — سهام لاتينو',
      ogDescription: 'معلومات الخصوصية وحماية البيانات في سهام لاتينو.',
      ogImage: '/img/seo/home-hero-ar.jpg',
      ogImageType: 'image/jpeg',
      ogLocale: 'ar_AR',
      schema: 'webpage',
      breadcrumb: { ar: 'الخصوصية', en: 'Privacy' },
    },
    en: {
      title: 'Privacy Policy | Seham Latino',
      description: 'Privacy policy for the Seham Latino website and academy — how we handle your data.',
      ogTitle: 'Privacy Policy — Seham Latino',
      ogDescription: 'Privacy and data protection at Seham Latino.',
      ogImage: '/img/seo/home-hero-en.webp',
      ogImageType: 'image/webp',
      ogLocale: 'en_US',
      schema: 'webpage',
      breadcrumb: { ar: 'الخصوصية', en: 'Privacy' },
    },
  },
  {
    id: 'accessibility',
    arFile: 'accessibility.html',
    enFile: 'en/accessibility.html',
    path: '/accessibility.html',
    enPath: '/en/accessibility.html',
    sitemapPriority: '0.2',
    ar: {
      title: 'إمكانية الوصول | سهام لاتينو',
      description:
        'بيان إمكانية الوصول لموقع سهام لاتينو والتزامنا بتجربة واضحة ومتاحة لجميع الزائرات.',
      ogTitle: 'إمكانية الوصول — سهام لاتينو',
      ogDescription: 'التزام سهام لاتينو بتجربة ويب أكثر وصولاً.',
      ogImage: '/img/seo/home-hero-ar.jpg',
      ogImageType: 'image/jpeg',
      ogLocale: 'ar_AR',
      schema: 'webpage',
      breadcrumb: { ar: 'إمكانية الوصول', en: 'Accessibility' },
    },
    en: {
      title: 'Accessibility Statement | Seham Latino',
      description:
        'Accessibility statement for sehamlatino.co and our commitment to a clearer, more inclusive experience.',
      ogTitle: 'Accessibility — Seham Latino',
      ogDescription: 'Our commitment to a more accessible web experience.',
      ogImage: '/img/seo/home-hero-en.webp',
      ogImageType: 'image/webp',
      ogLocale: 'en_US',
      schema: 'webpage',
      breadcrumb: { ar: 'إمكانية الوصول', en: 'Accessibility' },
    },
  },
]

/** FAQ copy mirrored from public FAQ pages (for FAQPage schema only). */
export const FAQ_SCHEMA = {
  ar: [
    ['هل الدورة مناسبة للمبتدئات تماما؟', 'نعم، تبدأ من الأساسيات ولا تتطلب أي خبرة سابقة في الباتشاتا.'],
    ['هل أحتاج إلى شريك للرقص؟', 'لا، هذه دورة ليدي ستايل فردية.'],
    ['هل الدروس مسجلة؟', 'نعم، يمكنك مشاهدتها أونلاين في الوقت الذي يناسبك.'],
    ['كم عدد الدروس؟', 'عشرة دروس، مدة كل درس نحو 15 إلى 25 دقيقة.'],
    ['ما مدة الوصول إلى الدورة؟', '12 شهرا من التسجيل والدفع.'],
    ['هل يمكنني تحميل الدروس؟', 'لا، الدروس متاحة للمشاهدة أونلاين فقط.'],
  ],
  en: [
    ['Is it suitable for complete beginners?', 'Yes. It starts with the basics and requires no previous bachata experience.'],
    ['Do I need a dance partner?', 'No. It is a solo Lady Style course.'],
    ['Are the lessons recorded?', 'Yes. You can watch them online whenever it suits you.'],
    ['How many lessons are included?', 'Ten lessons, each about 15 to 25 minutes.'],
    ['How long is course access?', 'Twelve months from enrollment and payment.'],
    ['Can I download the lessons?', 'No. Lessons are available for online viewing only.'],
  ],
}

export const PRIVATE_NOINDEX_FILES = [
  'library.html',
  'en/library.html',
  'lesson.html',
  'en/lesson.html',
  'account.html',
  'en/account.html',
  'checkout.html',
  'en/checkout.html',
  'register.html',
  'en/register.html',
  'gift.html',
  'en/gift.html',
  'redeem-gift.html',
  'en/redeem-gift.html',
]

export function buildJsonLd(page, locale, url) {
  const meta = locale === 'ar' ? page.ar : page.en
  const graph = []

  const orgBlock = {
    '@type': 'Organization',
    '@id': ORG_ID,
    name: 'Seham Latino',
    alternateName: 'سهام لاتينو',
    url: absolute('/'),
    description:
      locale === 'ar'
        ? 'أكاديمية متخصصة في تعليم الباتشاتا والرقص اللاتيني للنساء من خلال الكورسات الأونلاين والدروس الحضورية والتدريب الخاص.'
        : 'A women’s academy for Bachata and Latin dance through online courses, in-person classes, and private training.',
    founder: { '@id': PERSON_ID },
    sameAs: ['https://www.instagram.com/sehamlatin/'],
  }

  const personBlock = {
    '@type': 'Person',
    '@id': PERSON_ID,
    name: 'Seham Atallah',
    alternateName: 'سهام عطاالله',
    jobTitle: locale === 'ar' ? 'مدرّبة رقص لاتيني' : 'Latin Dance Instructor',
    url: absolute('/about.html'),
    worksFor: { '@id': ORG_ID },
    knowsAbout: ['Bachata', 'Bachata Lady Style', 'Latin Dance', 'Dance Education'],
  }

  if (meta.schema === 'home') {
    graph.push(
      orgBlock,
      personBlock,
      {
        '@type': 'WebSite',
        '@id': WEBSITE_ID,
        url: absolute('/'),
        name: 'Seham Latino',
        alternateName: 'سهام لاتينو',
        publisher: { '@id': ORG_ID },
        inLanguage: ['ar', 'en'],
      },
      {
        '@type': 'WebPage',
        '@id': `${url}#webpage`,
        url,
        name: meta.title,
        description: meta.description,
        isPartOf: { '@id': WEBSITE_ID },
        about: { '@id': ORG_ID },
        inLanguage: locale === 'ar' ? 'ar' : 'en',
        primaryImageOfPage: {
          '@type': 'ImageObject',
          url: absolute(meta.ogImage),
        },
      },
    )
    return graph
  }

  graph.push(orgBlock, personBlock)

  const webpage = {
    '@type': 'WebPage',
    '@id': `${url}#webpage`,
    url,
    name: meta.title,
    description: meta.description,
    isPartOf: { '@id': WEBSITE_ID },
    inLanguage: locale === 'ar' ? 'ar' : 'en',
  }
  graph.push(webpage)

  if (meta.breadcrumb) {
    const label = locale === 'ar' ? meta.breadcrumb.ar : meta.breadcrumb.en
    graph.push({
      '@type': 'BreadcrumbList',
      '@id': `${url}#breadcrumb`,
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: locale === 'ar' ? 'الرئيسية' : 'Home',
          item: locale === 'ar' ? absolute('/') : absolute('/en/'),
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: label,
          item: url,
        },
      ],
    })
  }

  if (meta.schema === 'about') {
    graph.push({
      '@type': 'ProfilePage',
      '@id': `${url}#profile`,
      url,
      mainEntity: { '@id': PERSON_ID },
      inLanguage: locale === 'ar' ? 'ar' : 'en',
    })
  }

  if (meta.schema === 'course') {
    graph.push({
      '@type': 'Course',
      '@id': `${url}#course`,
      name: locale === 'ar' ? 'باتشاتا ليدي ستايل للمبتدئات' : 'Bachata Lady Style for Beginners',
      description: meta.description,
      provider: { '@id': ORG_ID },
      url,
      inLanguage: locale === 'ar' ? 'ar' : 'en',
      educationalLevel: locale === 'ar' ? 'مبتدئات' : 'Beginner',
      teaches: locale === 'ar' ? 'باتشاتا ليدي ستايل' : 'Bachata Lady Style',
      hasCourseInstance: {
        '@type': 'CourseInstance',
        courseMode: 'online',
        courseWorkload: locale === 'ar' ? 'PT10H' : 'PT10H',
      },
    })
  }

  if (meta.schema === 'faq') {
    const pairs = FAQ_SCHEMA[locale]
    graph.push({
      '@type': 'FAQPage',
      '@id': `${url}#faq`,
      mainEntity: pairs.map(([q, a]) => ({
        '@type': 'Question',
        name: q,
        acceptedAnswer: { '@type': 'Answer', text: a },
      })),
    })
  }

  return graph
}