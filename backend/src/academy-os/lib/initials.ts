export function personInitials(firstName?: string | null, lastName?: string | null, fallback?: string): string {
  const a = firstName?.trim()?.[0]
  const b = lastName?.trim()?.[0]
  if (a && b) return `${a}${b}`.toUpperCase()
  if (a) return a.toUpperCase()
  if (fallback) return fallback.slice(0, 2).toUpperCase()
  return '?'
}