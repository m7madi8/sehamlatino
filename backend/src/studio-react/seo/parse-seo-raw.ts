import type { Metadata } from 'next'

function matchAttr(tag: string, attr: string): string | undefined {
  const re = new RegExp(`${attr}=["']([^"']+)["']`, 'i')
  return tag.match(re)?.[1]
}

function matchMeta(seoRaw: string, name: string): string | undefined {
  const re = new RegExp(`<meta[^>]+name=["']${name}["'][^>]*>`, 'i')
  const tag = seoRaw.match(re)?.[0]
  if (!tag) return undefined
  return matchAttr(tag, 'content')
}

function matchOg(seoRaw: string, prop: string): string | undefined {
  const re = new RegExp(`<meta[^>]+property=["']${prop}["'][^>]*>`, 'i')
  const tag = seoRaw.match(re)?.[0]
  if (!tag) return undefined
  return matchAttr(tag, 'content')
}

function matchHreflang(seoRaw: string): Record<string, string> {
  const langs: Record<string, string> = {}
  const re = /<link[^>]+rel=["']alternate["'][^>]*>/gi
  for (const tag of seoRaw.match(re) ?? []) {
    const hrefLang = matchAttr(tag, 'hreflang')
    const href = matchAttr(tag, 'href')
    if (hrefLang && href) langs[hrefLang] = href
  }
  return langs
}

/** Maps legacy seoRaw block to Next Metadata (canonical, hreflang, OG). */
export function metadataFromStudioSeoRaw(seoRaw: string): Metadata {
  const titleMatch = seoRaw.match(/<title>([^<]*)<\/title>/i)
  const title = titleMatch?.[1] ?? ''
  const description = matchMeta(seoRaw, 'description')
  const canonical = seoRaw.match(/<link[^>]+rel=["']canonical["'][^>]*>/i)
  const canonicalHref = canonical ? matchAttr(canonical[0], 'href') : undefined
  const languages = matchHreflang(seoRaw)

  const openGraph: Metadata['openGraph'] = {
    type: 'website',
    siteName: matchOg(seoRaw, 'og:site_name'),
    title: matchOg(seoRaw, 'og:title') ?? title,
    description: matchOg(seoRaw, 'og:description') ?? description ?? undefined,
    url: matchOg(seoRaw, 'og:url') ?? canonicalHref,
    locale: matchOg(seoRaw, 'og:locale') ?? undefined,
    images: matchOg(seoRaw, 'og:image')
      ? [{ url: matchOg(seoRaw, 'og:image')! }]
      : undefined,
  }

  return {
    title,
    description: description ?? undefined,
    alternates: {
      canonical: canonicalHref,
      languages,
    },
    openGraph,
    twitter: {
      card: 'summary_large_image',
      title: matchMeta(seoRaw, 'twitter:title') ?? title,
      description: matchMeta(seoRaw, 'twitter:description') ?? description ?? undefined,
      images: matchMeta(seoRaw, 'twitter:image') ? [matchMeta(seoRaw, 'twitter:image')!] : undefined,
    },
    robots: matchMeta(seoRaw, 'robots'),
    authors: matchMeta(seoRaw, 'author') ? [{ name: matchMeta(seoRaw, 'author')! }] : undefined,
  }
}

/** JSON-LD script body (without outer script tag) from seoRaw when present. */
export function jsonLdFromStudioSeoRaw(seoRaw: string): string | null {
  const m = seoRaw.match(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/i)
  return m?.[1]?.trim() ?? null
}