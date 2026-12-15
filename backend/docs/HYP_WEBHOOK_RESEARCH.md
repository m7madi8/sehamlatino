# Hyp Pay — Webhook research (Seham Phase 1)

Date: 2025-12-11. Sources: Hyp developer docs + `hyp-payment-kit` reference.

## Hyp Pay (YaadPay) — `developers.hyp.co.il/pay`

**Confirmed**

- Server-side assurance for hosted checkout is documented as **payment completion redirect** followed by **`APISign` + `What=VERIFY`** with the **raw redirect query** (parameter order preserved).
  - [Transaction validation](https://developers.hyp.co.il/pay/security/transaction-validation.md)
- API traffic: HTTP **GET** to `https://pay.hyp.co.il/p/`; bodies are **URL-encoded** strings; `CCode` in the body is authoritative (not HTTP status alone).
  - [API Actions](https://developers.hyp.co.il/pay/reference/actions)

**Not found in Pay developer documentation**

- A Pay-product webhook subscription with documented payload schema, HMAC headers, or signature verification for standard hosted card checkout (parallel to Stripe-style webhooks).

The in-repo reference (`hyp-payment-kit/docs/hyp-pay.md`) states Pay confirmation does **not** use a separate server webhook URL; it aligns with the official VERIFY flow above.

## Hyp Enterprise — separate product

**Confirmed**

- **Amazon SNS** POST webhooks for Enterprise payment page integration, including `SubscriptionConfirmation` and transaction notifications.
  - [Enterprise webhooks](https://developers.hyp.co.il/enterprise/payment-page-integration/webhooks)
- Verification uses **SNS message signing** (SigningCertURL, SignatureVersion), not the Pay `VERIFY` query pattern.

## Merchant portal UI (needs Hyp confirmation)

Some merchants report a “webhook URL” field in terminal settings. That behaviour is **not** specified in Hyp Pay dev docs reviewed for Phase 1. Before implementing a Pay webhook route, confirm with Hyp support:

- Product line (Pay vs Enterprise)
- Event types and payload format
- Authentication / signature algorithm
- Whether `Id`, `Order`, `Amount`, and currency are included
- Recommended pairing with `VERIFY` (recommended: **always VERIFY before fulfillment**)

## Seham policy (forward-looking)

1. Webhook or SNS delivery alone is **not** sufficient to mark `payments.verificationStatus = verified`.
2. Fulfillment (enrollment) only after server verification matches order `totalMinor` + `currency` + `orderReference`.
3. Phase 1 implements **no webhook HTTP handler**; service layer documents status in `src/services/hyp/webhook.ts`.