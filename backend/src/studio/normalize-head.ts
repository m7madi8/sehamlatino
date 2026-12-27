/** Root-absolute asset URLs so CSS/JS load from /en/*.html and /*.html alike. */
export function normalizeStudioHeadTail(headTail: string): string {
  return normalizeStudioAssetUrls(headTail)
}

/** Normalize relative studio asset URLs in a full HTML document or fragment. */
export function normalizeStudioAssetUrls(html: string): string {
  return html
    .replaceAll('../css/', '/css/')
    .replaceAll('../js/', '/js/')
    .replaceAll('../img/', '/img/')
    .replaceAll('../assets/', '/assets/')
    .replaceAll('../vendor/', '/vendor/')
    .replaceAll('href="css/', 'href="/css/')
    .replaceAll('src="js/', 'src="/js/')
    .replaceAll('href="img/', 'href="/img/')
    .replaceAll('src="img/', 'src="/img/')
    .replaceAll('href="assets/', 'href="/assets/')
    .replaceAll('src="assets/', 'src="/assets/')
    .replaceAll('src="vendor/', 'src="/vendor/')
    .replaceAll('href="en/index.html"', 'href="/en/"')
    .replaceAll('href="../index.html"', 'href="/"')
    .replaceAll('href="/en/index.html"', 'href="/en/"')
}

/** Home hash links (gift, hero) → App Router paths so anchors land on the right locale. */
export function normalizeStudioHomeAnchors(html: string, locale: 'ar' | 'en'): string {
  const home = locale === 'en' ? '/en' : ''
  return html
    .replaceAll('href="index.html#gift"', `href="${home}/#gift"`)
    .replaceAll('href="index.html#home"', `href="${home}/#home"`)
}

export function normalizeStudioPageHtml(html: string, relativeSourceFile: string): string {
  const locale = relativeSourceFile.startsWith('en/') ? 'en' : 'ar'
  return normalizeStudioHomeAnchors(normalizeStudioAssetUrls(html), locale)
}

const HEADING_DISPLAY_SAFE =
  '<link href="/css/heading-display-safe.css?v=h1-safe-1" rel="stylesheet"/>'

const SECTION_REVEAL_ASSETS = `
<link href="/css/section-reveal.css?v=section-reveal-1" rel="stylesheet"/>
<script>document.documentElement.classList.add("js-seham-reveal-pending")</script>
<script defer src="/js/scroll-reveal-utils.js?v=reveal-85-1"></script>
<script defer src="/js/section-reveal.js?v=reveal-85-1"></script>`

/** Prevent decorative Arabic headings from clipping (load last in head). */
export function injectHeadingDisplaySafe(headInnerHtml: string): string {
  if (headInnerHtml.includes('heading-display-safe.css')) return headInnerHtml
  return `${headInnerHtml}\n${HEADING_DISPLAY_SAFE}`
}

function isContactStudioPage(relativeSourceFile?: string): boolean {
  return Boolean(relativeSourceFile && /(^|\/)contact\.html$/i.test(relativeSourceFile))
}

/** Section fades on marketing pages served via App Router (see MOTION_ARCHITECTURE.md). */
export function injectPublicMotionAssets(
  headInnerHtml: string,
  relativeSourceFile?: string,
): string {
  if (isContactStudioPage(relativeSourceFile)) {
    return injectHeadingDisplaySafe(headInnerHtml)
  }
  let out = headInnerHtml
  if (!out.includes('section-reveal.js')) out = `${out}\n${SECTION_REVEAL_ASSETS}`
  return injectHeadingDisplaySafe(out)
}