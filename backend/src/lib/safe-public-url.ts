/**
 * HTTPS URLs allowed in customer-facing email CTAs (same site only).
 */
export function normalizeSafePublicUrl(raw: unknown, allowedBaseUrls: string[]): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return null
  }
  if (parsed.protocol !== 'https:') return null

  const allowed = new Set(
    allowedBaseUrls.map((base) => {
      try {
        return new URL(base.replace(/\/$/, '')).origin
      } catch {
        return null
      }
    }).filter(Boolean) as string[],
  )

  if (!allowed.has(parsed.origin)) return null
  return parsed.toString()
}