/**
 * Hyp Pay (YaadPay) refund support — research summary (Phase 2F).
 *
 * ## Hyp Pay product (developers.hyp.co.il/pay)
 *
 * - Hosted checkout flow documents APISign, Payment Page redirect, and **VERIFY** for settlement.
 * - Public Pay API docs reviewed for Phase 2F do **not** describe a documented server-side Refund API
 *   for the same hosted terminal integration Seham uses.
 * - Do not call undocumented refund endpoints; administrative approval ≠ money movement.
 *
 * ## Hyp Enterprise
 *
 * - Enterprise integrations may expose separate refund / void operations under merchant contracts.
 *   That surface is product-specific and is **not** wired in Seham until contracted and documented.
 *
 * ## Seham policy
 *
 * - Refund **request** and staff **approval** live in `refunds` collection only.
 * - Order `paymentStatus` becomes `refunded` only on `confirmRefundFromProvider` with a provider reference
 *   through `commerceSystem` context (future VERIFY / Enterprise callback).
 */

export type HypRefundResearchStatus = {
  payProductDocumentedRefundApi: false
  sehamLiveRefundSubmissionImplemented: false
  administrativeApprovalAffectsOrderPaymentStatus: false
}

export function describeHypRefundResearchStatus(): HypRefundResearchStatus {
  return {
    payProductDocumentedRefundApi: false,
    sehamLiveRefundSubmissionImplemented: false,
    administrativeApprovalAffectsOrderPaymentStatus: false,
  }
}