export type StudioLocale = 'ar' | 'en'

export type StudioChromeCopy = {
  skip: string
  brandAria: string
  library: string
  registerCta: string
  menuOpen: string
  menuClose: string
  menuAria: string
  navAria: string
  menuLinks: Array<{ href: string; label: string; membership?: boolean }>
  menuLinksWithMembership: Array<{ href: string; label: string; membership?: boolean }>
  menuCta: string
  instagramAria: string
  emailAria: string
  footerHeadline: [string, string]
  footerColumns: Array<{ title: string; links: Array<{ href: string; label: string }> }>
  footerLegal: { privacy: string; accessibility: string; cookies: string }
  footerMotto: string
}

const MENU_SVG = {
  home: 'm3 10 9-7 9 7M5 9v12h14V9M9 21v-8h6v8',
  course: 'm3 8 9-5 9 5-9 5-9-5Zm0 5 9 5 9-5M3 18l9 5 9-5',
  classes: 'M7 3v5M17 3v5M3 11h18',
  heart: 'M12 21S3 15 3 9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6-9 12-9 12Z',
  person: 'M4 21c0-9 16-9 16 0',
} as const

export const STUDIO_CHROME: Record<StudioLocale, StudioChromeCopy> = {
  ar: {
    skip: 'انتقلي للمحتوى',
    brandAria: 'سهام لاتينو — الرئيسية',
    library: 'مكتبتي',
    registerCta: 'سجلي الآن',
    menuOpen: 'فتح القائمة',
    menuClose: 'إغلاق القائمة',
    menuAria: 'القائمة الرئيسية',
    navAria: 'التنقل',
    menuLinks: [
      { href: 'index.html#home', label: 'الرئيسية' },
      { href: 'online-course.html', label: 'دورة الباتشاتا' },
      { href: 'index.html#classes', label: 'حصص حيفا' },
      { href: 'coaching.html', label: 'Private Lessons Online' },
      { href: 'self-training.html', label: 'التنمية الذاتية' },
      { href: 'about.html', label: 'قصتي' },
    ],
    menuLinksWithMembership: [
      { href: 'index.html#home', label: 'الرئيسية' },
      { href: 'online-course.html', label: 'دورة الباتشاتا' },
      { href: 'index.html#classes', label: 'حصص حيفا' },
      { href: 'coaching.html', label: 'Private Lessons Online' },
      { href: 'self-training.html', label: 'التنمية الذاتية' },
      { href: 'membership.html', label: 'العضوية', membership: true },
      { href: 'about.html', label: 'قصتي' },
    ],
    menuCta: 'سجلي الآن',
    instagramAria: 'إنستغرام',
    emailAria: 'البريد الإلكتروني',
    footerHeadline: ['اكتشفي نفسك', 'من خلال الرقص'],
    footerColumns: [
      { title: 'تعلّمي', links: [{ href: 'online-course.html', label: 'باتشاتا ليدي ستايل' }, { href: 'courses.html', label: 'الأكاديمية' }] },
      { title: 'الأكاديمية', links: [{ href: 'library.html', label: 'مكتبتي' }, { href: 'membership.html', label: 'العضوية' }] },
      { title: 'نحن هنا', links: [{ href: 'contact.html', label: 'تواصلي' }, { href: 'faq.html', label: 'الأسئلة الشائعة' }, { href: 'videos.html', label: 'فيديوهات' }] },
    ],
    footerLegal: { privacy: 'الخصوصية', accessibility: 'إمكانية الوصول', cookies: 'ملفات الارتباط' },
    footerMotto: 'DANCE · LOVE · GROW',
  },
  en: {
    skip: 'Skip to content',
    brandAria: 'Seham Latino home',
    library: 'My Library',
    registerCta: 'Register Now',
    menuOpen: 'Open menu',
    menuClose: 'Close menu',
    menuAria: 'Main menu',
    navAria: 'Navigation',
    menuLinks: [
      { href: 'index.html#home', label: 'Home' },
      { href: 'online-course.html', label: 'Bachata course' },
      { href: 'index.html#classes', label: 'Haifa classes' },
      { href: 'coaching.html', label: 'Private Lessons Online' },
      { href: 'self-training.html', label: 'Self development' },
      { href: 'about.html', label: 'My story' },
    ],
    menuLinksWithMembership: [
      { href: 'index.html#home', label: 'Home' },
      { href: 'online-course.html', label: 'Bachata course' },
      { href: 'index.html#classes', label: 'Haifa classes' },
      { href: 'coaching.html', label: 'Private Lessons Online' },
      { href: 'self-training.html', label: 'Self development' },
      { href: 'membership.html', label: 'Membership', membership: true },
      { href: 'about.html', label: 'My story' },
    ],
    menuCta: 'Register Now',
    instagramAria: 'Instagram',
    emailAria: 'Email',
    footerHeadline: ['Discover yourself', 'through dance'],
    footerColumns: [
      { title: 'Learn', links: [{ href: 'online-course.html', label: 'Bachata Lady Style' }, { href: 'courses.html', label: 'Academy' }] },
      { title: 'Academy', links: [{ href: 'library.html', label: 'My library' }, { href: 'membership.html', label: 'Membership' }] },
      { title: 'We are here', links: [{ href: 'contact.html', label: 'Contact' }, { href: 'faq.html', label: 'FAQs' }, { href: 'videos.html', label: 'Short films' }] },
    ],
    footerLegal: { privacy: 'Privacy', accessibility: 'Accessibility', cookies: 'Cookie settings' },
    footerMotto: 'DANCE · LOVE · GROW',
  },
}

/** Arabic menu on `/en/coaching.html` (canonical file uses RTL + ../about). */
export const MENU_LINKS_COACHING_EN_PATH: StudioChromeCopy['menuLinks'] = [
  { href: 'index.html#home', label: 'الرئيسية' },
  { href: 'online-course.html', label: 'دورة الباتشاتا' },
  { href: 'index.html#classes', label: 'حصص حيفا' },
  { href: 'coaching.html', label: 'Private Lessons Online' },
  { href: 'self-training.html', label: 'التنمية الذاتية' },
  { href: 'membership.html', label: 'العضوية', membership: true },
  { href: '../about.html', label: 'قصتي' },
]

export { MENU_SVG }