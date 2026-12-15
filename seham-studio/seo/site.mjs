/** Official site origin — all canonical, OG, sitemap, and schema URLs. */
export const SITE_ORIGIN = 'https://www.sehamlatino.co'

export const ORG_ID = `${SITE_ORIGIN}/#organization`
export const PERSON_ID = `${SITE_ORIGIN}/#seham`
export const WEBSITE_ID = `${SITE_ORIGIN}/#website`

export function absolute(path) {
  if (!path || path === '/') return `${SITE_ORIGIN}/`
  const p = path.startsWith('/') ? path : `/${path}`
  return `${SITE_ORIGIN}${p}`
}