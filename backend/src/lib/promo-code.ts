export function normalizePromoCode(raw: string | undefined | null): string {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')
}

export function isPromoCodeInput(raw: unknown): raw is string {
  return typeof raw === 'string' && normalizePromoCode(raw).length > 0
}
