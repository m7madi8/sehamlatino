import { SITE_ORIGIN, absolute } from '../seo/site.mjs'
import { buildJsonLd } from '../seo/pages.mjs'

export function buildSeoHeadBlock({ page, locale, file }) {
  const meta = locale === 'ar' ? page.ar : page.en
  const canonicalPath = locale === 'ar' ? page.path : page.enPath
  const url = absolute(canonicalPath)
  const arUrl = absolute(page.path)
  const enUrl = absolute(page.enPath)
  const altLocale = locale === 'ar' ? 'en_US' : 'ar_AR'
  const ogImage = absolute(meta.ogImage)
  const twitterDesc = meta.twitterDescription || meta.ogDescription

  const graph = buildJsonLd(page, locale, url)
  const jsonLd = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 2)

  return `<!-- SEO:BEGIN -->
<title>${escapeHtml(meta.title)}</title>
<meta name="description" content="${escapeAttr(meta.description)}"/>
<meta name="author" content="Seham Latino"/>
<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"/>
<link rel="canonical" href="${url}"/>
<link rel="alternate" hreflang="ar" href="${arUrl}"/>
<link rel="alternate" hreflang="en" href="${enUrl}"/>
<link rel="alternate" hreflang="x-default" href="${arUrl}"/>
<meta property="og:type" content="website"/>
<meta property="og:site_name" content="Seham Latino"/>
<meta property="og:locale" content="${meta.ogLocale}"/>
<meta property="og:locale:alternate" content="${altLocale}"/>
<meta property="og:title" content="${escapeAttr(meta.ogTitle)}"/>
<meta property="og:description" content="${escapeAttr(meta.ogDescription)}"/>
<meta property="og:url" content="${url}"/>
<meta property="og:image" content="${ogImage}"/>
<meta property="og:image:type" content="${meta.ogImageType}"/>
<meta property="og:image:width" content="1200"/>
<meta property="og:image:height" content="630"/>
<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:title" content="${escapeAttr(meta.ogTitle)}"/>
<meta name="twitter:description" content="${escapeAttr(twitterDesc)}"/>
<meta name="twitter:image" content="${ogImage}"/>
<script type="application/ld+json">
${jsonLd}
</script>
<!-- SEO:END -->`
}

export function buildPrivateRobotsBlock() {
  return `<!-- SEO:BEGIN -->
<meta name="robots" content="noindex, nofollow"/>
<link rel="canonical" href="${SITE_ORIGIN}/"/>
<!-- SEO:END -->`
}

function escapeAttr(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
}

function escapeHtml(s) {
  return escapeAttr(s)
}

export function stripLegacySeo(html) {
  let out = html
  out = out.replace(/<!-- SEO:BEGIN -->[\s\S]*?<!-- SEO:END -->\n?/g, '')
  out = out.replace(/<title>[\s\S]*?<\/title>\n?/gi, '')
  out = out.replace(/<meta\s+name=["']description["'][^>]*>\n?/gi, '')
  out = out.replace(/<meta\s+content=[^>]*\s+name=["']description["'][^>]*>\n?/gi, '')
  out = out.replace(/<meta\s+name=["']author["'][^>]*>\n?/gi, '')
  out = out.replace(/<meta\s+name=["']robots["'][^>]*>\n?/gi, '')
  out = out.replace(/<link\s+rel=["']canonical["'][^>]*>\n?/gi, '')
  out = out.replace(/<link\s+rel=["']alternate["'][^>]*hreflang[^>]*>\n?/gi, '')
  out = out.replace(/<meta\s+property=["']og:[^"']+["'][^>]*>\n?/gi, '')
  out = out.replace(/<meta\s+name=["']twitter:[^"']+["'][^>]*>\n?/gi, '')
  out = out.replace(/<!-- Open Graph -->[\s\S]*?<!-- X \/ Twitter Card -->[\s\S]*?(?=<link|<meta|<script)/i, '')
  out = out.replace(/<!-- Canonical URL -->[\s\S]*?<!-- International SEO -->[\s\S]*?(?=<link|<meta|<script)/i, '')
  out = out.replace(/<!-- Structured Data[\s\S]*?<\/script>\s*/i, '')
  out = out.replace(/<script\s+type=["']application\/ld\+json["']>[\s\S]*?<\/script>\s*/gi, '')
  return out
}

export function injectSeoAfterViewport(html, block) {
  const re = /(<meta[^>]*name=["']viewport["'][^>]*\/?>\s*)/i
  if (!re.test(html)) {
    throw new Error('viewport meta not found')
  }
  return html.replace(re, `$1${block}\n`)
}

export { SITE_ORIGIN, absolute }