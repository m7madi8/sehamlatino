import Script from 'next/script'

/** Thin marketing stack: studio.css + sl-menu.css + studio.js (privacy-class pages). */
export function StudioThinHeadAssets() {
  return (
    <>
      <meta content="#f6eee6" name="theme-color" />
      <link href="/img/brand/favicon.png" rel="icon" />
      <link href="/css/studio.css?v=autour-nums-1" rel="stylesheet" />
      <link href="/css/sl-menu.css?v=sl-menu-wa-1" rel="stylesheet" />
      <link href="/css/heading-display-safe.css?v=h1-safe-1" rel="stylesheet" />
      <Script defer src="/js/studio.js?v=promo-copy-1" strategy="afterInteractive" />
    </>
  )
}