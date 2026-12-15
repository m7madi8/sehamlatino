/** Production Studio URLs (must stay literal after Next.js migration). */
export const VIEWPORT_WIDTHS = [375, 768, 1280, 1440] as const

export type BaselinePage = {
  slug: string
  locale: 'ar' | 'en'
  path: string
  sourceFile: string
  requiresAuth: boolean
  usesApi: boolean
  usesHyp: boolean
  usesBunny: boolean
  seoIndex: boolean
}

const AR_SLUGS: Array<{
  slug: string
  file: string
  requiresAuth?: boolean
  usesApi?: boolean
  usesHyp?: boolean
  usesBunny?: boolean
  seoIndex?: boolean
}> = [
  { slug: 'home', file: 'index.html', usesApi: true, seoIndex: true },
  { slug: 'about', file: 'about.html', seoIndex: true },
  { slug: 'online-course', file: 'online-course.html', usesApi: true, seoIndex: true },
  { slug: 'courses', file: 'courses.html', seoIndex: true },
  { slug: 'classes', file: 'classes.html', seoIndex: true },
  { slug: 'coaching', file: 'coaching.html', usesApi: true, seoIndex: true },
  { slug: 'self-training', file: 'self-training.html', seoIndex: true },
  { slug: 'faq', file: 'faq.html', seoIndex: true },
  { slug: 'contact', file: 'contact.html', seoIndex: true },
  { slug: 'videos', file: 'videos.html', seoIndex: true },
  { slug: 'privacy', file: 'privacy.html', seoIndex: true },
  { slug: 'accessibility', file: 'accessibility.html', seoIndex: true },
  { slug: 'account', file: 'account.html', requiresAuth: true, usesApi: true, seoIndex: false },
  { slug: 'library', file: 'library.html', requiresAuth: true, usesApi: true, seoIndex: false },
  { slug: 'lesson', file: 'lesson.html', requiresAuth: true, usesApi: true, usesBunny: true, seoIndex: false },
  { slug: 'register', file: 'register.html', usesApi: true, seoIndex: false },
  { slug: 'checkout', file: 'checkout.html', usesApi: true, usesHyp: true, seoIndex: false },
  { slug: 'gift', file: 'gift.html', usesApi: true, seoIndex: false },
  { slug: 'redeem-gift', file: 'redeem-gift.html', usesApi: true, seoIndex: false },
  { slug: 'membership', file: 'membership.html', seoIndex: false },
  { slug: 'not-found', file: '404.html', seoIndex: false },
]

function arPath(file: string): string {
  if (file === 'index.html') return '/'
  return `/${file}`
}

function enPath(file: string): string {
  if (file === 'index.html') return '/en/'
  return `/en/${file}`
}

export const BASELINE_PAGES: BaselinePage[] = []

for (const row of AR_SLUGS) {
  BASELINE_PAGES.push({
    slug: row.slug,
    locale: 'ar',
    path: arPath(row.file),
    sourceFile: row.file,
    requiresAuth: row.requiresAuth ?? false,
    usesApi: row.usesApi ?? false,
    usesHyp: row.usesHyp ?? false,
    usesBunny: row.usesBunny ?? false,
    seoIndex: row.seoIndex ?? false,
  })
  if (row.slug !== 'not-found') {
    BASELINE_PAGES.push({
      slug: row.slug,
      locale: 'en',
      path: enPath(row.file),
      sourceFile: `en/${row.file}`,
      requiresAuth: row.requiresAuth ?? false,
      usesApi: row.usesApi ?? false,
      usesHyp: row.usesHyp ?? false,
      usesBunny: row.usesBunny ?? false,
      seoIndex: row.seoIndex ?? false,
    })
  }
}