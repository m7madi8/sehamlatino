/** Marketing `.html` routes served under App Router (AR + EN). Keep in sync with middleware. */
export const STUDIO_HTML_PATHS = new Set([
  '/index.html',
  '/about.html',
  '/online-course.html',
  '/courses.html',
  '/classes.html',
  '/classes-individual.html',
  '/classes-groups.html',
  '/classes-couples.html',
  '/coaching.html',
  '/self-training.html',
  '/faq.html',
  '/contact.html',
  '/videos.html',
  '/privacy.html',
  '/accessibility.html',
  '/account.html',
  '/library.html',
  '/lesson.html',
  '/register.html',
  '/checkout.html',
  '/registration-payment-return.html',
  '/gift-payment-return.html',
  '/payment-return.html',
  '/gift.html',
  '/redeem-gift.html',
  '/membership.html',
  '/404.html',
  '/en/index.html',
  '/en/about.html',
  '/en/online-course.html',
  '/en/courses.html',
  '/en/classes.html',
  '/en/classes-individual.html',
  '/en/classes-groups.html',
  '/en/classes-couples.html',
  '/en/coaching.html',
  '/en/self-training.html',
  '/en/faq.html',
  '/en/contact.html',
  '/en/videos.html',
  '/en/privacy.html',
  '/en/accessibility.html',
  '/en/account.html',
  '/en/library.html',
  '/en/lesson.html',
  '/en/register.html',
  '/en/checkout.html',
  '/en/registration-payment-return.html',
  '/en/gift-payment-return.html',
  '/en/payment-return.html',
  '/en/gift.html',
  '/en/redeem-gift.html',
  '/en/membership.html',
])

export function isStudioMarketingPath(pathname: string): boolean {
  return pathname === '/' || pathname === '/en' || STUDIO_HTML_PATHS.has(pathname)
}

export function resolveStudioSourceFile(pathname: string): string {
  if (pathname === '/' || pathname === '/index.html') return 'index.html'
  if (pathname === '/en' || pathname === '/en/index.html') return 'en/index.html'
  if (pathname === '/404.html') return '404.html'
  if (!isStudioMarketingPath(pathname)) return '404.html'
  if (pathname.startsWith('/en/')) return `en/${pathname.slice(4)}`
  if (pathname.startsWith('/') && pathname.endsWith('.html')) return pathname.slice(1)
  throw new Error(`Unknown studio marketing pathname: ${pathname}`)
}