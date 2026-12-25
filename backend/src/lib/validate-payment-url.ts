/**
 * Validate payment checkout URLs for email CTAs.
 * Only accepts HTTPS URLs from trusted Hyp payment provider origins.
 */

/**
 * Trusted Hyp payment provider origins (exact match required).
 * These are the official Hyp Pay hosted payment page domains.
 */
const TRUSTED_HYP_ORIGINS = new Set([
  'https://pay.hyp.co.il',
  // Add other verified Hyp origins here if needed (e.g., staging, other regions)
])

/**
 * Invalid URL patterns that must be rejected for security.
 */
const INVALID_PATTERNS = [
  // Embedded credentials: user:pass@host
  /@/,

  // Unexpected ports (allow 443 for HTTPS, reject others)
  /:(?!443\/)\d+\//,

  // Deceptive subdomains (hyp.something.com instead of pay.hyp.co.il)
  // This is handled by exact origin matching, but we add explicit checks
]

export type PaymentUrlValidationErrorCode =
  | 'missing'
  | 'malformed'
  | 'not_https'
  | 'untrusted_origin'
  | 'has_credentials'
  | 'invalid_port'

export class PaymentUrlValidationError extends Error {
  constructor(
    message: string,
    readonly code: PaymentUrlValidationErrorCode,
  ) {
    super(message)
    this.name = 'PaymentUrlValidationError'
  }
}

/**
 * Validates a payment checkout URL for use in email CTAs.
 *
 * Requirements:
 * - Must be a valid URL
 * - Must use HTTPS only (HTTP rejected)
 * - Must be from a trusted Hyp origin
 * - Must not contain embedded credentials
 * - Must not use unexpected ports
 * - Preserves all query parameters unchanged
 *
 * @param rawUrl - The raw URL string to validate
 * @returns The validated URL string if valid
 * @throws PaymentUrlValidationError if the URL is invalid
 */
export function validatePaymentCheckoutUrl(rawUrl: string | null | undefined): string {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw new PaymentUrlValidationError(
      'Payment URL is missing or invalid',
      'missing',
    )
  }

  const trimmed = rawUrl.trim()
  if (!trimmed) {
    throw new PaymentUrlValidationError(
      'Payment URL is empty',
      'missing',
    )
  }

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new PaymentUrlValidationError(
      'Payment URL is malformed',
      'malformed',
    )
  }

  // Must be HTTPS only
  if (parsed.protocol !== 'https:') {
    throw new PaymentUrlValidationError(
      'Payment URL must use HTTPS',
      'not_https',
    )
  }

  // Check for embedded credentials (user:pass@host)
  if (parsed.username || parsed.password) {
    throw new PaymentUrlValidationError(
      'Payment URL must not contain credentials',
      'has_credentials',
    )
  }

  // Check for unexpected ports (only allow default 443 for HTTPS)
  if (parsed.port && parsed.port !== '443') {
    throw new PaymentUrlValidationError(
      'Payment URL uses unexpected port',
      'invalid_port',
    )
  }

  // Exact origin match against trusted Hyp origins
  const origin = parsed.origin
  if (!TRUSTED_HYP_ORIGINS.has(origin)) {
    throw new PaymentUrlValidationError(
      `Payment URL origin ${origin} is not trusted`,
      'untrusted_origin',
    )
  }

  // URL is valid - return the original with all query parameters preserved
  return parsed.toString()
}

/**
 * Safely validates a payment URL and returns null if invalid instead of throwing.
 * Useful for optional validation where you want to silently reject invalid URLs.
 */
export function safeValidatePaymentCheckoutUrl(rawUrl: string | null | undefined): string | null {
  try {
    return validatePaymentCheckoutUrl(rawUrl)
  } catch {
    return null
  }
}
