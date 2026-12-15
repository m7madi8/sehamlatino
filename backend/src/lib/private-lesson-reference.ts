import { randomBytes } from 'crypto'

export function generatePrivateLessonRequestReference(now = new Date()): string {
  const y = now.getUTCFullYear()
  const m = String(now.getUTCMonth() + 1).padStart(2, '0')
  const d = String(now.getUTCDate()).padStart(2, '0')
  const suffix = randomBytes(5).toString('hex').slice(0, 10).toUpperCase()
  return `PLR-${y}${m}${d}-${suffix}`
}