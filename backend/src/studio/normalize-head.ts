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

const SECTION_REVEAL_ASSETS = `
<link href="/css/section-reveal.css?v=section-reveal-1" rel="stylesheet"/>
<script>document.documentElement.classList.add("js-seham-reveal-pending")</script>
<script defer src="/js/section-reveal.js?v=section-reveal-1"></script>`

/** Section fades on marketing pages served via App Router (see MOTION_ARCHITECTURE.md). */
export function injectPublicMotionAssets(headInnerHtml: string): string {
  if (headInnerHtml.includes('section-reveal.js')) return headInnerHtml
  return `${headInnerHtml}\n${SECTION_REVEAL_ASSETS}`
}