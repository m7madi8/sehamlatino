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
  whatsappAria: string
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

/** Arabic silk menu (matches `seham-studio/tools/sync-ar-menu.py`). */
export const AR_MENU_LINKS: StudioChromeCopy['menuLinks'] = [
  { href: 'index.html#home', label: 'الرئيسية' },
  { href: 'online-course.html', label: 'دورة الباتشاتا' },
  { href: 'about.html', label: 'قصتي' },
  { href: 'classes.html', label: 'دروس الوجاهي' },
  { href: 'coaching.html', label: 'دروس الأونلاين' },
  { href: 'classes-couples.html', label: 'رقص الأزواج' },
  { href: 'self-training.html', label: 'التنمية الذاتية' },
  { href: 'gift.html', label: 'الهدايا' },
]

export const AR_MENU_LINKS_WITH_MEMBERSHIP: StudioChromeCopy['menuLinksWithMembership'] = [
  ...AR_MENU_LINKS.slice(0, -1),
  { href: 'membership.html', label: 'العضوية', membership: true },
  { href: 'gift.html', label: 'الهدايا' },
]

export const STUDIO_CHROME: Record<StudioLocale, StudioChromeCopy> = {
  ar: {
    skip: 'إلى المحتوى',
    brandAria: 'سهام لاتينو — الرئيسية',
    library: 'مكتبتي',
    registerCta: 'التسجيل',
    menuOpen: 'فتح القائمة',
    menuClose: 'إغلاق القائمة',
    menuAria: 'القائمة الرئيسية',
    navAria: 'التنقل',
    menuLinks: AR_MENU_LINKS,
    menuLinksWithMembership: AR_MENU_LINKS_WITH_MEMBERSHIP,
    menuCta: 'التسجيل',
    instagramAria: 'إنستغرام',
    whatsappAria: 'واتساب',
    emailAria: 'البريد الإلكتروني',
    footerHeadline: ['اكتشفي نفسك', 'من خلال الرقص'],
    footerColumns: [
      { title: 'التعلّم', links: [{ href: 'online-course.html', label: 'باتشاتا ليدي ستايل' }, { href: 'courses.html', label: 'الأكاديمية' }] },
      { title: 'الأكاديمية', links: [{ href: 'library.html', label: 'مكتبتي' }, { href: 'membership.html', label: 'العضوية' }] },
      { title: 'نحن هنا', links: [{ href: 'contact.html', label: 'للتواصل' }, { href: 'videos.html', label: 'فيديوهات' }] },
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
    whatsappAria: 'WhatsApp',
    emailAria: 'Email',
    footerHeadline: ['Discover yourself', 'through dance'],
    footerColumns: [
      { title: 'Learn', links: [{ href: 'online-course.html', label: 'Bachata Lady Style' }, { href: 'courses.html', label: 'Academy' }] },
      { title: 'Academy', links: [{ href: 'library.html', label: 'My library' }, { href: 'membership.html', label: 'Membership' }] },
      { title: 'We are here', links: [{ href: 'contact.html', label: 'Contact' }, { href: 'videos.html', label: 'Short films' }] },
    ],
    footerLegal: { privacy: 'Privacy', accessibility: 'Accessibility', cookies: 'Cookie settings' },
    footerMotto: 'DANCE · LOVE · GROW',
  },
}

/** Arabic silk menu on `/en/coaching.html` (RTL chrome, links under `/en/`). */
export const MENU_LINKS_COACHING_EN_PATH: StudioChromeCopy['menuLinks'] = [
  { href: 'index.html#home', label: 'الرئيسية' },
  { href: 'online-course.html', label: 'دورة الباتشاتا' },
  { href: 'about.html', label: 'قصتي' },
  { href: 'classes.html', label: 'دروس الوجاهي' },
  { href: 'coaching.html', label: 'دروس الأونلاين' },
  { href: 'classes-couples.html', label: 'رقص الأزواج' },
  { href: 'self-training.html', label: 'التنمية الذاتية' },
  { href: 'membership.html', label: 'العضوية', membership: true },
  { href: 'gift.html', label: 'الهدايا' },
]

export { MENU_SVG }