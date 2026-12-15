/** Parse and merge Google identity claims without overwriting student-edited names. */

export type GoogleNameClaims = {
  given_name?: string
  family_name?: string
  name?: string
  picture?: string
}

const PLACEHOLDER_FIRST = new Set(['student', 'user', 'طالبة', 'طالب', 'account'])
const PLACEHOLDER_LAST = new Set(['account', 'حساب', 'user', 'student'])

/** Particles kept with the following token when splitting a full name. */
const LEADING_PARTICLES = new Set([
  'ال',
  'آل',
  'بن',
  'ابن',
  'بنت',
  'أبو',
  'ابو',
  'أم',
  'ام',
  'عبد',
  'al',
  'el',
  'bin',
  'bint',
  'ibn',
  'abu',
  'umm',
  'de',
  'da',
  'del',
  'della',
  'van',
  'von',
  'di',
])

function clipName(value: string, max = 80): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, max)
}

export function isPlaceholderName(value: string | null | undefined): boolean {
  const v = String(value || '').trim().toLowerCase()
  if (!v) return true
  return PLACEHOLDER_FIRST.has(v) || PLACEHOLDER_LAST.has(v)
}

export function isPlaceholderFirstName(value: string | null | undefined): boolean {
  return isPlaceholderName(value)
}

export function isPlaceholderLastName(value: string | null | undefined): boolean {
  return isPlaceholderName(value)
}

function realToken(value: string): boolean {
  return !isPlaceholderName(value)
}

function splitFullName(full: string): { firstName: string; lastName: string } {
  const tokens = clipName(full).split(' ').filter(Boolean)
  if (!tokens.length) return { firstName: '', lastName: '' }
  if (tokens.length === 1) return { firstName: tokens[0], lastName: '' }

  const first: string[] = [tokens[0]]
  let index = 1
  const head = tokens[0].toLowerCase()
  if (LEADING_PARTICLES.has(head) || head.startsWith('عبد')) {
    first.push(tokens[1])
    index = 2
  }
  return {
    firstName: first.join(' '),
    lastName: tokens.slice(index).join(' '),
  }
}

/**
 * given_name + family_name first. Only if both are missing, split `name`.
 * Never uses the email local-part. Never returns Student/Account.
 */
export function namesFromGoogleProfile(claims: GoogleNameClaims): { firstName: string; lastName: string } {
  const given = clipName(String(claims.given_name || ''))
  const family = clipName(String(claims.family_name || ''))
  if (realToken(given) || realToken(family)) {
    return {
      firstName: realToken(given) ? given : '',
      lastName: realToken(family) ? family : '',
    }
  }
  const full = clipName(String(claims.name || ''))
  if (!full || isPlaceholderName(full) || full.includes('@')) return { firstName: '', lastName: '' }
  const split = splitFullName(full)
  return {
    firstName: realToken(split.firstName) ? split.firstName : '',
    lastName: realToken(split.lastName) ? split.lastName : '',
  }
}

export type GooglePhotoHint = {
  url?: string
  default?: boolean
  metadata?: { primary?: boolean; source?: { type?: string } }
}

export function isDefaultGooglePicture(raw: string | null | undefined): boolean {
  const v = String(raw || '').toLowerCase()
  return v.includes('default-user') || /\/a\/default(?:[/?#]|$)/.test(v)
}

/** Newest non-default Google profile photo (primary / PROFILE first). */
export function pickLatestGooglePhotoUrl(photos: GooglePhotoHint[] | undefined): string | null {
  if (!photos?.length) return null
  const usable = photos.filter((photo) => photo.url && !photo.default && !isDefaultGooglePicture(photo.url))
  usable.sort((a, b) => {
    const score = (photo: GooglePhotoHint) =>
      (photo.metadata?.primary ? 4 : 0) + (photo.metadata?.source?.type === 'PROFILE' ? 2 : 0)
    return score(b) - score(a)
  })
  return sanitizeGooglePictureUrl(usable[0]?.url)
}

/** Allow only Google-hosted HTTPS avatar URLs. */
export function sanitizeGooglePictureUrl(raw: string | null | undefined): string | null {
  if (!raw) return null
  if (isDefaultGooglePicture(raw)) return null
  try {
    const url = new URL(String(raw).trim())
    if (url.protocol !== 'https:') return null
    const host = url.hostname.toLowerCase()
    const ok =
      host === 'lh3.googleusercontent.com' ||
      host.endsWith('.googleusercontent.com') ||
      host === 'googleusercontent.com' ||
      host.endsWith('.ggpht.com')
    if (!ok) return null
    if (url.username || url.password) return null
    let href = url.toString()
    if (/=s\d+(-c)?\b/.test(href)) {
      href = href.replace(/=s\d+(-c)?\b/, '=s256$1')
    } else if (!url.searchParams.has('sz')) {
      url.searchParams.set('sz', '256')
      href = url.toString()
    }
    return href
  } catch {
    return null
  }
}

export function googleProfileFill(
  student: { firstName?: string | null; lastName?: string | null; avatarUrl?: string | null },
  names: { firstName: string; lastName: string },
  picture: string | null,
): Record<string, string> {
  const data: Record<string, string> = {}
  if (isPlaceholderFirstName(student.firstName) && names.firstName) {
    data.firstName = names.firstName
  }
  if (isPlaceholderLastName(student.lastName) && names.lastName) {
    data.lastName = names.lastName
  }
  if (picture) {
    data.avatarUrl = picture
  }
  return data
}
