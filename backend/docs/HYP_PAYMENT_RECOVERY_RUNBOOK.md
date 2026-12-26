# Hyp payment recovery runbook

## Verified Hyp Pay constraints

- Confirmation is **redirect + APISign VERIFY** only ([transaction validation](https://developers.hyp.co.il/pay/security/transaction-validation.md)). There is **no** server callback and **no** order-based status lookup in this integration.
- Official docs document **`CCode=0`** as VERIFY success. Other codes are not fully enumerated publicly; Seham maps them in `src/services/hyp/verify-outcome.ts` (fail-closed, no automatic card decline on VERIFY non-zero).

## Email contract (recorded courses)

- **One** customer receipt: `order_confirmation` via `ensureCommercePurchaseEmails`, including **`invoiceUrl`** when an invoice exists.
- **Do not** enqueue a separate `invoice_email` for recorded-course purchases (`commerce-order-fulfillment` uses `enqueueEmail: false` on invoice + purchase emails with invoice link in confirmation).
- Registration orders may still use `invoice_email` — unchanged.

## Environment variables

| Variable | Required | Purpose |
|----------|----------|---------|
| `HYP_RETURN_EVIDENCE_ENCRYPTION_KEY` | **Production** | 64 hex chars (32 bytes) AES-256-GCM key for encrypted redirect evidence |
| `HYP_PAYMENT_RECOVERY_WORKER_ENABLED` | Staging/prod when ready | `true` to run cron recovery worker |
| `NOTIFICATION_WORKER_SECRET` / `CRON_SECRET` | Workers | Bearer auth for `/api/internal/workers/payment-recovery` |

Generate key: `openssl rand -hex 32`

## Migration order

1. `20261226_200000_hyp_return_evidence` (additive `hyp_return_evidence` table)
2. Deploy app code **before** enabling worker flag

## Worker schedule (Vercel Hobby)

- Cron minimum interval: **15 minutes** (`vercel.json` → `payment-recovery-worker`).
- `after()` may schedule a faster first retry; durable backoff is in `hyp_return_evidence.next_attempt_at` (1m → 24h, then `needs_review`).

## Monitoring

Structured `[hyp-pay]` events include: `hyp_evidence_saved`, `hyp_evidence_save_alert`, `hyp_verify_configuration_error`, `hyp_duplicate_charge`, `hyp_evidence_purge_failed`.

Staff queue: `listHypPaymentsRequiringStaffReview` + evidence rows in `needs_review`.

## Rollback

- Disable `HYP_PAYMENT_RECOVERY_WORKER_ENABLED`.
- Do **not** drop `hyp_return_evidence` in production rollback — preserves retry material.
- Redeploy previous app revision; evidence rows remain for manual VERIFY replay from Academy OS (future) or ops scripts.

## Rollout gates

### A. Staging (Hyp test terminal `00100…`)

- [ ] Success: VERIFY `CCode=0` → `verified`, fulfillment, `order_confirmation` only (invoice link inside).
- [ ] VERIFY outage (`999` / timeout): order stays `processing`, evidence `retrying`, worker settles after mock recovery.
- [ ] Closed browser: initiated payment appears in staff review after 30 minutes; not auto paid/unpaid.
- [ ] Fulfillment failure then recovery worker replay.

### B. Human approval before production

- [ ] Migration applied on production branch DB
- [ ] `HYP_RETURN_EVIDENCE_ENCRYPTION_KEY` set in Vercel production
- [ ] Worker flag **off** on first deploy, then enabled after smoke

### C. One small real payment (account **without** course access)

Pass only if **without manual DB edits**:

- [ ] `PAID_CONFIRMED`, `paymentVerificationStatus=verified` (not `merchant_verified`)
- [ ] Order `paid` / `fulfilled`, exactly one active enrollment, lesson opens
- [ ] One invoice; **one** `order_confirmation` email received with working invoice link
- [ ] Replaying return URL is idempotent (no duplicate charge, no duplicate enrollment)