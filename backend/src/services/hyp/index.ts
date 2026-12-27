export { HypError, type HypErrorCode } from '@/services/hyp/errors'
export type {
  HypBuildSignInput,
  HypFetchResult,
  HypHostedPaymentMethods,
  HypSignCustomer,
  HypSignSessionResult,
  HypVerifyOutcome,
  HypVerifyResult,
} from '@/services/hyp/types'

export {
  HYP_PAY_API_BASE,
  assertHypCredentialsPresent,
  assertHypPayOperational,
  getHypHostedPaymentMethods,
  getHypPayConfig,
  getHypPayConfigFromEnv,
  isHypPayConfigured,
  isHypPayOperational,
  isHypTestTerminal,
  resetHypConfigCacheForTests,
  type HypPayConfig,
} from '@/services/hyp/config'

export {
  assertHypDisplayCurrency,
  currencyToHypCoin,
  hypAmountMatchesMinor,
  hypCoinToDisplayCurrency,
  hypMajorToMinor,
  isHypCoinSupportedForSeham,
  minorToHypAmountString,
  resolveHypRedirectDisplayCurrency,
} from '@/services/hyp/currency'

export { buildHypSignRequestParams, type BuiltSignRequest } from '@/services/hyp/build-sign-request'
export {
  HYP_INSTALLMENT_MAX_TASH,
  HYP_INSTALLMENT_TIER_HIGH_ILS_MINOR,
  HYP_INSTALLMENT_TIER_LOW_ILS_MINOR,
  resolveHypSignTash,
} from '@/services/hyp/installments'
export {
  buildHostedPaymentUrl,
  hypPayGet,
  requestPaymentPageSign,
  verifyHypRedirect,
  type HypFetchFn,
} from '@/services/hyp/client'
export { createHypHostedSignSession } from '@/services/hyp/sign-session'
export { classifyHypVerifyOutcome } from '@/services/hyp/verify-outcome'
export {
  assertHypPaymentDeploymentAllowed,
  resolveDeploymentMode,
  validateHypTerminalForDeployment,
  type DeploymentMode,
} from '@/services/hyp/deployment-guard'
export {
  extractRedirectQueryFromUrl,
  parseRedirectParamsPreservingOrder,
  readRedirectOrderRef,
  resolveHypRedirectOrderReference,
  type ParsedRedirectQuery,
  type ResolveHypOrderRefResult,
} from '@/services/hyp/redirect'
export {
  isHypSuccessCode,
  parseHypQueryResponse,
  parseHypStatusCode,
  signResponseLooksValid,
} from '@/services/hyp/parser'
export { logHypPaymentEvent, maskHypSecretsInQuery, safeHypLogUrl } from '@/services/hyp/logging'
export { describeHypWebhookResearchStatus, type HypWebhookResearchStatus } from '@/services/hyp/webhook'
export { describeHypRefundResearchStatus, type HypRefundResearchStatus } from '@/services/hyp/refund-research'
export { resolveHypReturnUrl } from '@/services/hyp/return-url'