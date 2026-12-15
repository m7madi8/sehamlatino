/** Hyp Pay integration errors (server-side; safe for logs — no secrets in messages). */
export type HypErrorCode =
  | 'HYP_DISABLED'
  | 'HYP_NOT_CONFIGURED'
  | 'HYP_LIVE_TERMINAL_FORBIDDEN'
  | 'HYP_TEST_TERMINAL_IN_PRODUCTION'
  | 'DEPLOYMENT_MODE_REQUIRED'
  | 'DEPLOYMENT_MODE_INVALID'
  | 'DEPLOYMENT_MODE_CONFLICT'
  | 'HYP_NETWORK'
  | 'HYP_SIGN_FAILED'
  | 'HYP_VERIFY_FAILED'
  | 'HYP_UNSUPPORTED_CURRENCY'
  | 'HYP_INVALID_AMOUNT'
  | 'HYP_INVALID_RESPONSE'
  | 'HYP_INVALID_REDIRECT_QUERY'

export class HypError extends Error {
  readonly code: HypErrorCode

  constructor(message: string, code: HypErrorCode) {
    super(message)
    this.name = 'HypError'
    this.code = code
  }
}