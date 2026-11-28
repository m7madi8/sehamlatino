import { randomBytes } from 'node:crypto'

/** Public-facing order reference (non-sequential). */
export function generateOrderReference(now = new Date()): string {
  const y = now.getUTCFullYear()
  const m = String(now.getUTCMonth() + 1).padStart(2, '0')
  const d = String(now.getUTCDate()).padStart(2, '0')
  const suffix = randomBytes(5).toString('hex').toUpperCase()
  return `SEA-${y}${m}${d}-${suffix}`
}