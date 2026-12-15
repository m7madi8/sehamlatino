/** Root-absolute asset URLs so CSS/JS load from /en/*.html and /*.html alike. */
export function normalizeStudioHeadTail(headTail: string): string {
  return headTail
    .replaceAll('../css/', '/css/')
    .replaceAll('../js/', '/js/')
    .replaceAll('../img/', '/img/')
    .replaceAll('href="css/', 'href="/css/')
    .replaceAll('src="js/', 'src="/js/')
    .replaceAll('href="img/', 'href="/img/')
    .replaceAll('src="img/', 'src="/img/')
}