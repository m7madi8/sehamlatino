/**
 * Hyp Pay (YaadPay) vs Hyp Enterprise webhooks — research summary for Seham Phase 1.
 *
 * ## Confirmed (Hyp Pay product — developers.hyp.co.il/pay)
 *
 * - Official transaction assurance is **APISign `VERIFY`** after the customer success redirect.
 *   See: https://developers.hyp.co.il/pay/security/transaction-validation
 * - Payment Page API uses GET to `https://pay.hyp.co.il/p/`; responses are URL-encoded, not JSON.
 * - The Pay documentation index does **not** document a merchant webhook subscription for hosted
 *   card checkout comparable to Stripe signed webhooks.
 * - The reference `hyp-payment-kit` explicitly states server webhooks are not part of Pay API flow.
 *
 * ## Confirmed (Hyp Enterprise — separate product)
 *
 * - Webhooks exist for **Hyp Enterprise** via **Amazon SNS** POST notifications.
 *   See: https://developers.hyp.co.il/enterprise/payment-page-integration/webhooks
 * - Subscription confirmation, `x-amz-sns-message-type`, SignatureVersion / SigningCertURL validation
 *   are part of the SNS protocol — not copied here until Seham contracts Enterprise SNS.
 *
 * ## Needs confirmation with Hyp merchant support
 *
 * - Whether a **Hyp Pay (YaadPay)** terminal UI offers a webhook URL field that delivers Pay redirect
 *   parameters server-to-server (undocumented in Pay dev docs as of Phase 1 research).
 * - Payload shape, retry policy, and signature mechanism if such a Pay webhook exists.
 * - Whether Pay + Enterprise SNS can fire for the same terminal (product boundary).
 *
 * ## Seham policy (Phase 2+)
 *
 * - Never treat webhook delivery alone as proof of payment.
 * - If Enterprise SNS is enabled: use as **async hint** only; still require VERIFY (or Enterprise
 *   inquire API if contracted) before `payments.verificationStatus = verified` and fulfillment.
 *
 * This module intentionally exposes **no** verifier implementation until a Pay-specific mechanism
 * is documented. Enterprise SNS verification belongs in a future `hyp-enterprise-sns.ts` after
 * merchant confirmation.
 */

export type HypWebhookResearchStatus = {
  payProductDocumentedWebhook: false
  payProductDocumentedVerification: 'redirect_plus_apisign_verify'
  enterpriseSnsWebhooksDocumented: true
  sehamPhase1WebhookVerifierImplemented: false
}

export function describeHypWebhookResearchStatus(): HypWebhookResearchStatus {
  return {
    payProductDocumentedWebhook: false,
    payProductDocumentedVerification: 'redirect_plus_apisign_verify',
    enterpriseSnsWebhooksDocumented: true,
    sehamPhase1WebhookVerifierImplemented: false,
  }
}